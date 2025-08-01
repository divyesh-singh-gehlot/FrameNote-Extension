if (window.__FRAME_NOTE_ACTIVE__) {
  console.log("[FrameNote] content.js already running. Skipping.");
} else {
  window.__FRAME_NOTE_ACTIVE__ = true;

let transcriptChunks = [];
let observer = null;
let currentVideoId = "";
let seenChunks = new Set();

function getVideoIdFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get("v");
}


function saveTranscript() {
  const fullText = transcriptChunks.join(" ");
  try {
    chrome.runtime.sendMessage({ action: "SAVE_TRANSCRIPT", data: fullText });
  } catch (err) {
    console.warn("[FrameNote] Could not send message to background:", err.message);
  }
}


function observeCaptions() {
  const captionsContainer = document.querySelector('.ytp-caption-window-container');
  const video = document.querySelector('video');

  if (!captionsContainer || !video) {
    console.warn("[FrameNote] Captions container or video element not found.");
    return;
  }

  if (observer) observer.disconnect();

  let isPlaying = false;

  const onPlay = () => {
    if (isPlaying) return;
    isPlaying = true;

    observer = new MutationObserver(() => {
      const segments = Array.from(document.querySelectorAll('.ytp-caption-segment'));
      const text = segments.map(el => el.textContent.trim()).join(" ").trim();

      if (text) {
        const hash = btoa(unescape(encodeURIComponent(text))).slice(0, 30);
        if (!seenChunks.has(hash)) {
          seenChunks.add(hash);
          transcriptChunks.push(text);
          saveTranscript();
          console.log("[FrameNote] Captured subtitle:", text);
        }
      }
    });

    observer.observe(captionsContainer, { childList: true, subtree: true });
    console.log("[FrameNote] Started observing after playback.");
  };

  video.addEventListener("play", onPlay, { once: true }); 
}


function stopObserving() {
  if (observer) observer.disconnect();
  observer = null;
  console.log("[FrameNote] Stopped observing subtitles.");
}

function resetTranscript() {
  transcriptChunks = [];
  seenChunks.clear();
  chrome.storage.local.set({ fullTranscript: "" });
}

function checkAndResetIfNewVideo() {
  const newVideoId = getVideoIdFromUrl();
  if (newVideoId && newVideoId !== currentVideoId) {
    console.log("[FrameNote] New video detected, resetting transcript.");
    currentVideoId = newVideoId;
    resetTranscript();
    observeCaptions();
  }
}

function waitForCaptionsAndStart() {
  const interval = setInterval(() => {
    const captionsContainer = document.querySelector('.ytp-caption-window-container');
    if (captionsContainer) {
      clearInterval(interval);
      currentVideoId = getVideoIdFromUrl();
      resetTranscript();
      observeCaptions();
    }
  }, 1000);
}

document.addEventListener("yt-navigate-finish", () => {
  console.log("[FrameNote] yt-navigate-finish event");
  setTimeout(checkAndResetIfNewVideo, 1000);
});

waitForCaptionsAndStart();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "START_OBSERVING") {
    observeCaptions();
    sendResponse({ status: "observing" });
  }

  if (request.action === "STOP_OBSERVING") {
    stopObserving();
    sendResponse({ status: "stopped" });
  }

  if (request.action === "GET_SAVED_TRANSCRIPT") {
    chrome.storage.local.get("fullTranscript", (data) => {
      sendResponse({ transcript: data.fullTranscript || "" });
    });
    return true;
  }
});

const SubtitleParser = (() => {
  let lastText = "";
  let fullTranscript = "";

  function captureVisibleCaptions() {
    const segments = Array.from(document.querySelectorAll(".ytp-caption-segment"));
    const text = segments.map(el => el.textContent.trim()).join(" ").trim();
    if (text && text !== lastText) {
      fullTranscript += " " + text;
      lastText = text;
    }
  }

  function startCapturing(interval = 1000) {
    fullTranscript = "";
    lastText = "";
    return setInterval(captureVisibleCaptions, interval);
  }

  function stopCapturing(intervalId) {
    clearInterval(intervalId);
    return fullTranscript.trim();
  }

  return {
    startCapturing,
    stopCapturing
  };
})();

}
