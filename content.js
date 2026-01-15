// Netflix IMDB Ratings Extension
class NetflixIMDBRatings {
  constructor() {
    this.apiKey = '3ec46412'; // OMDB API key
    this.baseUrl = 'https://www.omdbapi.com/';
    this.cache = new Map();
    this.observer = null;
    this.intersectionObserver = null;
    this.debounceTimer = null;
    this.processingQueue = new Set();
    this.isProcessing = false;
    this.init();
  }

  init() {
    // Wait for Netflix to load
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.startObserving());
    } else {
      this.startObserving();
    }
  }

  startObserving() {
    // Create a mutation observer with optimized settings
    this.observer = new MutationObserver((mutations) => {
      // Debounce the processing to avoid excessive calls
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
      }
      
      this.debounceTimer = setTimeout(() => {
        this.processMutations(mutations);
      }, 300); // 300ms debounce
    });

    // Start observing with more specific settings to reduce load
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false,
      characterData: false
    });

    // Check for existing popups after a delay
    setTimeout(() => this.checkForExistingPopups(), 1000);
  }

  processMutations(mutations) {
    if (this.isProcessing) return;
    
    const newNodes = new Set();
    mutations.forEach((mutation) => {
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE && !this.processingQueue.has(node)) {
            newNodes.add(node);
          }
        });
      }
    });

    if (newNodes.size > 0) {
      this.processNewNodes(newNodes);
    }
  }

  async processNewNodes(nodes) {
    this.isProcessing = true;
    
    for (const node of nodes) {
      if (this.processingQueue.has(node)) continue;
      
      this.processingQueue.add(node);
      
      // Use requestIdleCallback for non-blocking processing
      if (window.requestIdleCallback) {
        await new Promise(resolve => {
          window.requestIdleCallback(() => {
            this.handleNetflixPopup(node);
            resolve();
          }, { timeout: 100 });
        });
      } else {
        // Fallback for browsers without requestIdleCallback
        await new Promise(resolve => {
          setTimeout(() => {
            this.handleNetflixPopup(node);
            resolve();
          }, 0);
        });
      }
      
      this.processingQueue.delete(node);
    }
    
    this.isProcessing = false;
  }

  checkForExistingPopups() {
    // Look for Netflix info popup containers
    const popupSelectors = [
      '[data-uia="video-modal"]',
      '.video-modal',
      '.title-card-container',
      '.bob-card',
      '.title-card',
      '.bob-title-card',
      '.video-details-container',
      '.hero-video-container'
    ];

    console.log('Checking for existing popups...');
    popupSelectors.forEach(selector => {
      const popups = document.querySelectorAll(selector);
      console.log(`Found ${popups.length} elements for selector: ${selector}`);
      popups.forEach(popup => {
        console.log('Processing popup:', popup);
        this.handleNetflixPopup(popup);
      });
    });
  }

  handleNetflixPopup(element) {
    console.log('Handling Netflix popup:', element);
    
    // Skip if element is too small or not visible
    if (!this.isElementVisible(element)) {
      console.log('Element not visible, skipping');
      return;
    }
    
    // Look for Netflix movie/series info elements
    const titleElement = this.findTitleElement(element);
    if (!titleElement) {
      console.log('No title element found');
      return;
    }

    const title = this.extractTitle(titleElement);
    if (!title || title.length < 3) {
      console.log('Invalid title:', title);
      return;
    }

    // Check if we've already added the rating for this title
    const existingRating = element.querySelector('.netflix-imdb-rating');
    if (existingRating) {
      console.log('Rating already exists for this element');
      return;
    }

    // Skip if we're already processing this title
    if (this.processingQueue.has(element)) {
      console.log('Already processing this element');
      return;
    }

    console.log('Found Netflix title:', title);
    console.log('Element:', element);
    this.addIMDBRating(element, title);
  }

  isElementVisible(element) {
    if (!element) return false;
    
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    
    return (
      rect.width > 50 && 
      rect.height > 50 && 
      style.display !== 'none' && 
      style.visibility !== 'hidden' &&
      rect.top < window.innerHeight &&
      rect.bottom > 0
    );
  }

  findTitleElement(element) {
    // Common selectors for Netflix title elements
    const titleSelectors = [
      'h1[data-uia="video-title"]',
      '.title-card-title',
      '.bob-title',
      '.video-modal-title',
      'h1.title',
      '.title',
      '[data-uia="title-card-title"]',
      '.title-card-title-text',
      '.bob-title-text',
      'h1',
      'h2',
      '.ellipsize-text'
    ];

    for (const selector of titleSelectors) {
      const titleEl = element.querySelector(selector);
      if (titleEl && titleEl.textContent.trim()) {
        return titleEl;
      }
    }

    // Also check if the element itself is a title
    if (element.tagName === 'H1' || element.tagName === 'H2' || element.classList.contains('title')) {
      return element;
    }

    // Look for any text that might be a title (fallback)
    const allElements = element.querySelectorAll('*');
    for (const el of allElements) {
      const text = el.textContent.trim();
      if (text && text.length > 3 && text.length < 100 && 
          !text.includes('Watch') && !text.includes('Play') && 
          !text.includes('More Like This') && !text.includes('Cast') &&
          !text.includes('Genres') && !text.includes('Season') &&
          el.children.length === 0) { // No child elements (leaf node)
        return el;
      }
    }

    return null;
  }

  extractTitle(titleElement) {
    let title = titleElement.textContent.trim();
    
    // Clean up the title - remove common Netflix suffixes and metadata
    title = title.replace(/\s*\(.*?\)\s*$/, ''); // Remove parentheses
    title = title.replace(/\s*:\s*.*$/, ''); // Remove colon separators
    title = title.replace(/\s*-\s*.*$/, ''); // Remove dash separators
    title = title.replace(/\s*Season\s*\d+.*$/i, ''); // Remove season info
    title = title.replace(/\s*Episode\s*\d+.*$/i, ''); // Remove episode info
    title = title.replace(/\s*Part\s*\d+.*$/i, ''); // Remove part info
    title = title.replace(/\s*Chapter\s*\d+.*$/i, ''); // Remove chapter info
    title = title.replace(/\s*Limited\s*Series.*$/i, ''); // Remove limited series
    title = title.replace(/\s*Netflix\s*Original.*$/i, ''); // Remove Netflix original
    title = title.replace(/\s*HD.*$/i, ''); // Remove HD indicator
    title = title.replace(/\s*4K.*$/i, ''); // Remove 4K indicator
    title = title.replace(/\s*AD.*$/i, ''); // Remove audio description
    title = title.replace(/\s*R.*$/i, ''); // Remove rating
    
    // Clean up extra whitespace
    title = title.replace(/\s+/g, ' ').trim();
    
    return title;
  }

  async addIMDBRating(container, title) {
    try {
      console.log('Adding IMDB rating for:', title);
      
      // Create placeholder for rating
      const ratingContainer = this.createRatingContainer();
      
      // Find the best place to insert the rating
      const insertPoint = this.findInsertionPoint(container);
      console.log('Insert point found:', insertPoint);
      
      if (insertPoint) {
        insertPoint.appendChild(ratingContainer);
        console.log('Rating container added to DOM');
      } else {
        console.log('No insert point found, appending to container');
        container.appendChild(ratingContainer);
      }

      // Load immediately for debugging (temporarily disable intersection observer)
      console.log('Loading rating immediately for debugging');
      this.loadRatingData(ratingContainer, title);
    } catch (error) {
      console.error('Error adding IMDB rating:', error);
    }
  }

  setupIntersectionObserver() {
    this.intersectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        console.log('Intersection observer triggered:', entry.isIntersecting);
        if (entry.isIntersecting) {
          const container = entry.target;
          const title = container.dataset.title;
          console.log('Loading rating for title:', title);
          if (title) {
            this.loadRatingData(container, title);
            this.intersectionObserver.unobserve(container);
          }
        }
      });
    }, {
      rootMargin: '50px', // Start loading when 50px away from viewport
      threshold: 0.1
    });
  }

  async loadRatingData(ratingContainer, title) {
    try {
      console.log('Loading rating data for:', title);
      // Fetch IMDB data
      const imdbData = await this.fetchIMDBData(title);
      console.log('IMDB data received:', imdbData);
      
      if (imdbData && imdbData.imdbRating) {
        console.log('Updating rating display with:', imdbData.imdbRating);
        this.updateRatingDisplay(ratingContainer, imdbData);
      } else {
        console.log('No IMDB rating found, showing error');
        this.showRatingError(ratingContainer);
      }
    } catch (error) {
      console.error('Error loading rating data:', error);
      this.showRatingError(ratingContainer);
    }
  }

  createRatingContainer() {
    const container = document.createElement('div');
    container.className = 'netflix-imdb-rating';
    container.innerHTML = `
      <div class="imdb-rating-content">
        <span class="imdb-label">IMDB</span>
        <div class="stars-container">
          <div class="stars"></div>
        </div>
        <span class="rating-text">Loading...</span>
      </div>
    `;
    return container;
  }

  findInsertionPoint(container) {
    // Look for metadata area where we can insert the rating
    const metadataSelectors = [
      '[data-uia="video-metadata"]',
      '.video-metadata',
      '.title-card-metadata',
      '.bob-metadata'
    ];

    for (const selector of metadataSelectors) {
      const metadata = container.querySelector(selector);
      if (metadata) {
        return metadata;
      }
    }

    // Fallback: look for duration or other metadata elements
    const durationElement = container.querySelector('[data-uia="video-duration"]') || 
                           container.querySelector('.duration') ||
                           container.querySelector('.runtime');
    
    if (durationElement && durationElement.parentElement) {
      return durationElement.parentElement;
    }

    // Last resort: append to the container itself
    return container;
  }

  async fetchIMDBData(title) {
    // Check cache first
    if (this.cache.has(title)) {
      return this.cache.get(title);
    }

    console.log('Fetching IMDB data for title:', title);

    try {
      // First try search by title
      const searchUrl = `${this.baseUrl}?apikey=${this.apiKey}&t=${encodeURIComponent(title)}`;
      
      const response = await fetch(searchUrl);
      const data = await response.json();

      if (data.Response === 'True') {
        this.cache.set(title, data);
        return data;
      }

      // If exact title fails, try search API instead of title API
      // First try as movie
      let searchApiUrl = `${this.baseUrl}?apikey=${this.apiKey}&s=${encodeURIComponent(title)}&type=movie`;
      
      let searchResponse = await fetch(searchApiUrl);
      let searchData = await searchResponse.json();

      if (searchData.Response === 'True' && searchData.Search && searchData.Search.length > 0) {
        // Get the first result and fetch its detailed info
        const firstResult = searchData.Search[0];
        const detailUrl = `${this.baseUrl}?apikey=${this.apiKey}&i=${firstResult.imdbID}`;
        
        const detailResponse = await fetch(detailUrl);
        const detailData = await detailResponse.json();
        
        if (detailData.Response === 'True') {
          this.cache.set(title, detailData);
          return detailData;
        }
      }

      // If movie search fails, try as series
      searchApiUrl = `${this.baseUrl}?apikey=${this.apiKey}&s=${encodeURIComponent(title)}&type=series`;
      
      searchResponse = await fetch(searchApiUrl);
      searchData = await searchResponse.json();

      if (searchData.Response === 'True' && searchData.Search && searchData.Search.length > 0) {
        // Get the first result and fetch its detailed info
        const firstResult = searchData.Search[0];
        const detailUrl = `${this.baseUrl}?apikey=${this.apiKey}&i=${firstResult.imdbID}`;
        
        const detailResponse = await fetch(detailUrl);
        const detailData = await detailResponse.json();
        
        if (detailData.Response === 'True') {
          this.cache.set(title, detailData);
          return detailData;
        }
      }

      // If not found, try with year if available
      const yearMatch = title.match(/(\d{4})/);
      if (yearMatch) {
        const titleWithoutYear = title.replace(/\s*\(?\d{4}\)?/, '').trim();
        
        const yearSearchUrl = `${this.baseUrl}?apikey=${this.apiKey}&t=${encodeURIComponent(titleWithoutYear)}&y=${yearMatch[1]}`;
        const yearResponse = await fetch(yearSearchUrl);
        const yearData = await yearResponse.json();
        
        if (yearData.Response === 'True') {
          this.cache.set(title, yearData);
          return yearData;
        }
      }

      return null;
    } catch (error) {
      console.error('Error fetching IMDB data:', error);
      return null;
    }
  }

  updateRatingDisplay(container, data) {
    const rating = parseFloat(data.imdbRating);
    const starsContainer = container.querySelector('.stars');
    const ratingText = container.querySelector('.rating-text');

    // Create stars
    this.createStars(starsContainer, rating);
    
    // Update rating text
    ratingText.textContent = `${rating}/10`;
    ratingText.title = `${data.Title} (${data.Year}) - ${data.imdbVotes} votes`;

    // Add click handler to open IMDB page
    container.style.cursor = 'pointer';
    container.addEventListener('click', () => {
      window.open(`https://www.imdb.com/title/${data.imdbID}/`, '_blank');
    });
  }

  createStars(container, rating) {
    const maxStars = 5;
    const filledStars = Math.round((rating / 10) * maxStars);
    
    let starHTML = '';
    for (let i = 0; i < maxStars; i++) {
      const starClass = i < filledStars ? 'star-filled' : 'star-empty';
      starHTML += `<span class="star ${starClass}">★</span>`;
    }
    
    container.innerHTML = starHTML;
  }

  showRatingError(container) {
    const ratingText = container.querySelector('.rating-text');
    ratingText.textContent = 'N/A';
    ratingText.className = 'rating-text rating-error';
  }
}

// Initialize the extension when the script loads
if (window.location.hostname === 'www.netflix.com') {
  console.log('Netflix IMDB Ratings extension starting...');
  new NetflixIMDBRatings();
} else {
  console.log('Not on Netflix domain:', window.location.hostname);
}
