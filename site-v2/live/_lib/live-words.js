// Mark phrases in plain text; each page decides when they stay on one line.
window.LiveWords = (text, phrases) => window.LiveUI.esc(text).replace(phrases, word => `<span class="live-word">${word}</span>`);
