import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_updated": 0
}
CACHE_DURATION = 600  # 10 minutes cache

def parse_feed_data(xml_data):
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries_data = []
    
    for entry in root.findall('atom:entry', ns):
        entry_title = entry.find('atom:title', ns)
        date_str = entry_title.text.strip() if entry_title is not None else ""
        
        entry_updated = entry.find('atom:updated', ns)
        updated_iso = entry_updated.text.strip() if entry_updated is not None else ""
        
        entry_link = entry.find("atom:link[@rel='alternate']", ns)
        if entry_link is None:
            entry_link = entry.find("atom:link", ns)
        link_href = entry_link.attrib.get('href', '') if entry_link is not None else ""
        
        entry_id = entry.find('atom:id', ns)
        id_str = entry_id.text.strip() if entry_id is not None else ""
        
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        # Segment content by <h3>
        segments = re.split(r'(<h3>.*?</h3>)', content_html)
        
        # If no <h3> tags found, treat the entire content as one update
        if len(segments) <= 1:
            text_clean = re.sub(r'<[^>]+>', '', content_html).strip()
            text_clean = re.sub(r'\s+', ' ', text_clean)
            
            entries_data.append({
                'id': id_str,
                'date': date_str,
                'updated_iso': updated_iso,
                'link': link_href,
                'type': 'Update',
                'html': content_html.strip(),
                'text': text_clean
            })
        else:
            current_type = "Update"
            update_idx = 0
            for i in range(1, len(segments), 2):
                type_tag = segments[i]
                body_html = segments[i+1] if i+1 < len(segments) else ""
                
                m = re.match(r'<h3>(.*?)</h3>', type_tag)
                current_type = m.group(1).strip() if m else "Update"
                
                body_html_clean = body_html.strip()
                
                # Make relative links absolute if any (e.g. starting with /)
                # Google Cloud feeds usually have absolute links, but let's be safe
                body_html_clean = re.sub(
                    r'href="/', 
                    'href="https://cloud.google.com/', 
                    body_html_clean
                )
                
                text_clean = re.sub(r'<[^>]+>', '', body_html_clean).strip()
                text_clean = re.sub(r'\s+', ' ', text_clean)
                
                sub_id = f"{id_str}_{update_idx}"
                update_idx += 1
                
                entries_data.append({
                    'id': sub_id,
                    'date': date_str,
                    'updated_iso': updated_iso,
                    'link': link_href,
                    'type': current_type,
                    'html': body_html_clean,
                    'text': text_clean
                })
                
    return entries_data

def fetch_and_parse_releases(force=False):
    current_time = time.time()
    
    # Return cache if valid and force is False
    if cache["data"] is not None and not force:
        if current_time - cache["last_updated"] < CACHE_DURATION:
            return cache["data"], False
            
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        releases = parse_feed_data(xml_data)
        cache["data"] = releases
        cache["last_updated"] = current_time
        return releases, True
    except Exception as e:
        print(f"Error fetching feed: {e}")
        # If fetch fails, return cached data if available (stale-while-revalidate behavior)
        if cache["data"] is not None:
            return cache["data"], False
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force = request.args.get('force', 'false').lower() == 'true'
    try:
        releases, refetched = fetch_and_parse_releases(force=force)
        return jsonify({
            "success": True,
            "refetched": refetched,
            "last_updated": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(cache["last_updated"])),
            "releases": releases
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
