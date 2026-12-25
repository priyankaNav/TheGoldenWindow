// clicking the toolbar icon opens the app in a full tab
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: 'app.html' }));
