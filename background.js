// Background script for Netflix IMDB Ratings Extension
// This script handles extension lifecycle and any background tasks

chrome.runtime.onInstalled.addListener((details) => {
  console.log('Netflix IMDB Ratings extension installed');
  
  if (details.reason === 'install') {
    // First time installation
    console.log('First time installation - setting up extension');
  } else if (details.reason === 'update') {
    // Extension updated
    console.log('Extension updated to version:', chrome.runtime.getManifest().version);
  }
});

// Handle messages from content script if needed
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'log') {
    console.log('Content script message:', request.data);
  }
  
  // Respond to the message
  sendResponse({ received: true });
});

// Optional: Handle tab updates to ensure content script is active
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && tab.url.includes('netflix.com')) {
    console.log('Netflix page loaded, content script should be active');
  }
});

console.log('Netflix IMDB Ratings background script loaded');
