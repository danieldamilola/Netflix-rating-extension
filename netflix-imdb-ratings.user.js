// ==UserScript==
// @name         Netflix IMDB Ratings
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Add IMDB ratings to Netflix
// @author       You
// @match        https://www.netflix.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    const API_KEY = '3ec46412';
    const cache = new Map();
    const processedTitles = new Set();

    // Simple CSS
    const style = document.createElement('style');
    style.textContent = `
        .imdb-rating {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            margin: 5px 0;
            font-size: 14px;
            color: #fff;
        }
        .imdb-label {
            background: #f5c518;
            color: #000;
            padding: 2px 5px;
            border-radius: 3px;
            font-size: 10px;
            font-weight: bold;
        }
        .imdb-stars {
            color: #f5c518;
        }
        .imdb-text {
            color: #ccc;
            font-size: 12px;
        }
    `;
    document.head.appendChild(style);

    // Simple title finder
    function findTitle(element) {
        // Try common Netflix selectors
        const selectors = [
            '[data-uia="video-title"]',
            '[data-uia="title-card-title"]',
            'h1', 'h2'
        ];
        
        for (const sel of selectors) {
            const el = element.querySelector(sel);
            if (el && el.textContent.trim()) {
                return el.textContent.trim();
            }
        }
        
        // Fallback: find any text that looks like a title
        const text = element.textContent.trim();
        const lines = text.split('\n');
        for (const line of lines) {
            const clean = line.trim();
            if (clean.length > 3 && clean.length < 50 && 
                !clean.includes('Watch') && !clean.includes('Play') &&
                !clean.includes('Season') && !clean.includes('Episode')) {
                return clean;
            }
        }
        return null;
    }

    // API call for both movies and series
    async function getRating(title) {
        if (cache.has(title)) return cache.get(title);
        
        try {
            // Try movie first
            let url = `https://www.omdbapi.com/?apikey=${API_KEY}&t=${encodeURIComponent(title)}`;
            let response = await fetch(url);
            let data = await response.json();
            
            if (data.Response === 'True') {
                cache.set(title, data);
                return data;
            }
            
            // Try series if movie fails
            url = `https://www.omdbapi.com/?apikey=${API_KEY}&t=${encodeURIComponent(title)}&type=series`;
            response = await fetch(url);
            data = await response.json();
            
            if (data.Response === 'True') {
                cache.set(title, data);
                return data;
            }
            
            // Try search if exact title fails
            url = `https://www.omdbapi.com/?apikey=${API_KEY}&s=${encodeURIComponent(title)}`;
            response = await fetch(url);
            data = await response.json();
            
            if (data.Response === 'True' && data.Search && data.Search.length > 0) {
                const firstResult = data.Search[0];
                const detailUrl = `https://www.omdbapi.com/?apikey=${API_KEY}&i=${firstResult.imdbID}`;
                const detailResponse = await fetch(detailUrl);
                const detailData = await detailResponse.json();
                
                if (detailData.Response === 'True') {
                    cache.set(title, detailData);
                    return detailData;
                }
            }
        } catch (e) {
            console.log('API error:', e);
        }
        return null;
    }

    // Create rating display
    function createRating(rating) {
        const div = document.createElement('div');
        div.className = 'imdb-rating';
        
        const stars = '★'.repeat(Math.round(rating / 2));
        const starsDisplay = `<span class="imdb-stars">${stars}</span>`;
        
        div.innerHTML = `
            <span class="imdb-label">IMDB</span>
            ${starsDisplay}
            <span class="imdb-text">${rating}/10</span>
        `;
        
        return div;
    }

    // Main function
    function addRatings() {
        // Find all Netflix containers
        const containers = document.querySelectorAll([
            '[data-uia="video-modal"]',
            '.video-modal',
            '.title-card',
            '.bob-card',
            '.title-card-container',
            '.bob-title-card'
        ].join(','));
        
        containers.forEach(container => {
            // Skip if already has rating
            if (container.querySelector('.imdb-rating')) return;
            
            const title = findTitle(container);
            if (!title) return;
            
            // Skip if already processed this title
            if (processedTitles.has(title)) return;
            
            // Mark as processing
            processedTitles.add(title);
            
            // Add rating
            getRating(title).then(data => {
                if (data && data.imdbRating) {
                    // Double-check it wasn't added while waiting
                    if (!container.querySelector('.imdb-rating')) {
                        const ratingEl = createRating(parseFloat(data.imdbRating));
                        container.appendChild(ratingEl);
                    }
                }
            }).catch(() => {
                // Remove from processed if failed
                processedTitles.delete(title);
            });
        });
    }

    // Debounced observer to prevent excessive calls
    let timeoutId;
    const observer = new MutationObserver(() => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(addRatings, 1000);
    });
    
    observer.observe(document.body, { childList: true, subtree: true });
    
    // Initial run
    setTimeout(addRatings, 3000);

})();