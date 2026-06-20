// STATE MANAGEMENT
let allReleases = [];
let filteredReleases = [];
let activeCategory = 'all';
let searchQuery = '';
let selectedRelease = null;

// CONSTANTS
const CHAR_LIMIT = 280;
const CIRCLE_RADIUS = 12;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

// DOM ELEMENTS
const DOM = {
    releasesContainer: document.getElementById('releases-container'),
    loaderView: document.getElementById('loader-view'),
    emptyState: document.getElementById('empty-state'),
    resultsCount: document.getElementById('results-count'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    categoryFilters: document.getElementById('category-filters'),
    refreshBtn: document.getElementById('refresh-btn'),
    lastUpdatedText: document.getElementById('last-updated-text'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    
    // Tweet Modal
    tweetModal: document.getElementById('tweet-modal'),
    closeModalBtn: document.getElementById('close-modal-btn'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCounter: document.getElementById('char-counter'),
    charProgress: document.getElementById('char-progress'),
    copyTweetBtn: document.getElementById('copy-tweet-btn'),
    sendTweetBtn: document.getElementById('send-tweet-btn'),
    attachmentTitle: document.getElementById('attachment-title'),
    attachmentDesc: document.getElementById('attachment-desc'),
    copyToast: document.getElementById('copy-toast'),
    
    // Global Toast
    notificationToast: document.getElementById('notification-toast'),
    toastMessage: document.getElementById('toast-message')
};

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
    // Setup character count progress circle SVG
    if (DOM.charProgress) {
        DOM.charProgress.style.strokeDasharray = `${CIRCLE_CIRCUMFERENCE} ${CIRCLE_CIRCUMFERENCE}`;
        DOM.charProgress.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE;
    }
    
    setupEventListeners();
    fetchReleases();
});

// EVENT LISTENERS
function setupEventListeners() {
    // Refresh Button
    DOM.refreshBtn.addEventListener('click', () => {
        fetchReleases(true);
    });

    // Search Input
    DOM.searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        DOM.clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        applyFilters();
    });

    // Clear Search Button
    DOM.clearSearchBtn.addEventListener('click', () => {
        DOM.searchInput.value = '';
        searchQuery = '';
        DOM.clearSearchBtn.style.display = 'none';
        DOM.searchInput.focus();
        applyFilters();
    });

    // Category Filter Badges
    DOM.categoryFilters.addEventListener('click', (e) => {
        const target = e.target.closest('.filter-tag');
        if (!target) return;

        // Toggle Active Class
        document.querySelectorAll('.filter-tag').forEach(tag => tag.classList.remove('active'));
        target.classList.add('active');

        activeCategory = target.getAttribute('data-category');
        applyFilters();
    });

    // Reset Filters Button (Empty State)
    DOM.resetFiltersBtn.addEventListener('click', () => {
        DOM.searchInput.value = '';
        searchQuery = '';
        DOM.clearSearchBtn.style.display = 'none';
        
        document.querySelectorAll('.filter-tag').forEach(tag => tag.classList.remove('active'));
        document.querySelector('[data-category="all"]').classList.add('active');
        
        activeCategory = 'all';
        applyFilters();
    });

    // Modal Close
    DOM.closeModalBtn.addEventListener('click', closeModal);
    DOM.tweetModal.addEventListener('click', (e) => {
        if (e.target === DOM.tweetModal) closeModal();
    });

    // Tweet Textarea Typing
    DOM.tweetTextarea.addEventListener('input', () => {
        updateCharCount();
    });

    // Copy Tweet Button
    DOM.copyTweetBtn.addEventListener('click', () => {
        const text = DOM.tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showCopyToast();
        }).catch(err => {
            showToast("Failed to copy text: " + err);
        });
    });

    // Send Tweet Button
    DOM.sendTweetBtn.addEventListener('click', () => {
        const text = DOM.tweetTextarea.value;
        if (text.length > CHAR_LIMIT) {
            showToast("Tweet exceeds the 280-character limit!");
            return;
        }
        
        const encodedText = encodeURIComponent(text);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterUrl, '_blank');
        closeModal();
        showToast("Opened Twitter composer!");
    });
}

// FETCH RELEASES
async function fetchReleases(force = false) {
    // Start loader state
    DOM.refreshBtn.classList.add('spinning');
    DOM.refreshBtn.disabled = true;
    DOM.loaderView.style.display = 'grid';
    DOM.releasesContainer.style.display = 'none';
    DOM.emptyState.style.display = 'none';
    DOM.resultsCount.textContent = 'Fetching latest releases...';

    try {
        const url = `/api/releases${force ? '?force=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        
        if (data.success) {
            allReleases = data.releases;
            DOM.lastUpdatedText.textContent = `Feed updated: ${data.last_updated}`;
            
            if (force) {
                showToast(data.refetched ? "Release notes refreshed from live source!" : "Already up to date.");
            }
        } else {
            throw new Error(data.error || "Failed to retrieve releases");
        }
    } catch (error) {
        console.error("Error fetching release notes:", error);
        showToast(`Failed to fetch updates. Displaying cached data.`);
        DOM.lastUpdatedText.textContent = "Offline / Connection Error";
    } finally {
        // Stop loader state
        DOM.refreshBtn.classList.remove('spinning');
        DOM.refreshBtn.disabled = false;
        DOM.loaderView.style.display = 'none';
        DOM.releasesContainer.style.display = 'grid';
        
        applyFilters();
    }
}

// APPLY SEARCH AND CATEGORY FILTERS
function applyFilters() {
    filteredReleases = allReleases.filter(release => {
        // Search filter
        const matchesSearch = 
            release.date.toLowerCase().includes(searchQuery) ||
            release.type.toLowerCase().includes(searchQuery) ||
            release.text.toLowerCase().includes(searchQuery);

        // Category filter
        let matchesCategory = true;
        if (activeCategory !== 'all') {
            matchesCategory = release.type.toLowerCase() === activeCategory;
        }

        return matchesSearch && matchesCategory;
    });

    renderReleases();
}

// RENDER RELEASE CARDS
function renderReleases() {
    DOM.releasesContainer.innerHTML = '';
    
    // Update Results Meta
    DOM.resultsCount.textContent = `Showing ${filteredReleases.length} update${filteredReleases.length !== 1 ? 's' : ''}`;

    if (filteredReleases.length === 0) {
        DOM.releasesContainer.style.display = 'none';
        DOM.emptyState.style.display = 'block';
        return;
    }

    DOM.releasesContainer.style.display = 'grid';
    DOM.emptyState.style.display = 'none';

    filteredReleases.forEach(release => {
        const card = document.createElement('div');
        const categoryClass = `category-${release.type.toLowerCase().replace(/\s+/g, '-')}`;
        card.className = `release-card ${categoryClass}`;
        
        // Render Card Inner HTML
        card.innerHTML = `
            <div class="card-header">
                <span class="card-date">${release.date}</span>
                <span class="badge">${release.type}</span>
            </div>
            <div class="card-body">
                ${release.html}
            </div>
            <div class="card-footer">
                <a href="${release.link}" target="_blank" class="card-link">
                    Official Docs
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="7" y1="17" x2="17" y2="7"></line>
                        <polyline points="7 7 17 7 17 17"></polyline>
                    </svg>
                </a>
                <button class="btn-tweet" data-id="${release.id}">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Tweet</span>
                </button>
            </div>
        `;
        
        // Bind event to Tweet button
        const tweetBtn = card.querySelector('.btn-tweet');
        tweetBtn.addEventListener('click', () => openTweetModal(release));

        DOM.releasesContainer.appendChild(card);
    });
}

// OPEN TWEET MODAL
function openTweetModal(release) {
    selectedRelease = release;
    
    // Build default Tweet content
    const tweetHeader = `📢 BigQuery ${release.type} Update (${release.date}):\n\n`;
    const hashtags = `\n\n#BigQuery #GoogleCloud`;
    const link = `\nSource: ${release.link}`;
    
    // Truncate update text if necessary to fit standard character limits
    const maxTextLength = CHAR_LIMIT - tweetHeader.length - link.length - hashtags.length - 10; 
    let bodyText = release.text;
    if (bodyText.length > maxTextLength) {
        bodyText = bodyText.substring(0, maxTextLength - 3) + '...';
    }
    
    const draftText = `${tweetHeader}${bodyText}${link}${hashtags}`;
    
    DOM.tweetTextarea.value = draftText;
    DOM.attachmentTitle.textContent = `${release.type} - BigQuery Release Note`;
    DOM.attachmentDesc.textContent = release.text.substring(0, 120) + (release.text.length > 120 ? '...' : '');
    
    updateCharCount();
    
    DOM.tweetModal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // Lock page scroll
}

// CLOSE MODAL
function closeModal() {
    DOM.tweetModal.style.display = 'none';
    document.body.style.overflow = ''; // Unlock page scroll
    selectedRelease = null;
}

// UPDATE CHARACTER COUNT & VISUAL FEEDBACK
function updateCharCount() {
    const textLength = DOM.tweetTextarea.value.length;
    DOM.charCounter.textContent = `${textLength} / ${CHAR_LIMIT}`;
    
    // Character Progress Ring Percentage
    const percentage = Math.min((textLength / CHAR_LIMIT) * 100, 100);
    const offset = CIRCLE_CIRCUMFERENCE - (percentage / 100) * CIRCLE_CIRCUMFERENCE;
    
    DOM.charProgress.style.strokeDashoffset = offset;
    
    const counterWrapper = DOM.charCounter.parentElement;
    
    // Visual feedback color changes
    if (textLength > CHAR_LIMIT) {
        counterWrapper.className = 'char-count-wrapper danger';
        DOM.charProgress.style.stroke = '#f43f5e'; // Red
        DOM.sendTweetBtn.disabled = true;
    } else if (textLength > CHAR_LIMIT - 30) {
        counterWrapper.className = 'char-count-wrapper warning';
        DOM.charProgress.style.stroke = '#f97316'; // Orange
        DOM.sendTweetBtn.disabled = false;
    } else {
        counterWrapper.className = 'char-count-wrapper';
        DOM.charProgress.style.stroke = '#1d9bf0'; // X Blue
        DOM.sendTweetBtn.disabled = false;
    }
}

// TOAST NOTIFICATIONS
function showToast(message) {
    DOM.toastMessage.textContent = message;
    DOM.notificationToast.style.display = 'flex';
    DOM.notificationToast.classList.add('show');
    
    // Clear previous timeouts if click is spammed
    if (window.toastTimeout) {
        clearTimeout(window.toastTimeout);
    }
    
    window.toastTimeout = setTimeout(() => {
        DOM.notificationToast.classList.remove('show');
        setTimeout(() => {
            DOM.notificationToast.style.display = 'none';
        }, 300);
    }, 3500);
}

function showCopyToast() {
    DOM.copyToast.classList.add('show');
    setTimeout(() => {
        DOM.copyToast.classList.remove('show');
    }, 2000);
}
