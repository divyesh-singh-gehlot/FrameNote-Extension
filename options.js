document.addEventListener("DOMContentLoaded", async () => {
  const input = document.getElementById("gemini-key");
  const status = document.getElementById("status");
  const saveBtn = document.getElementById("save-btn");

  const { geminiKey } = await chrome.storage.sync.get("geminiKey");
  if (geminiKey) input.value = geminiKey;

  saveBtn.addEventListener("click", async () => {
    const key = input.value.trim();
    if (!key) {
      status.textContent = "Please enter a valid API key.";
      status.style.color = "red";
      return;
    }

    await chrome.storage.sync.set({ geminiKey: key });
    status.textContent = "✅ API key saved successfully.";
    status.style.color = "green";

    setTimeout(() => {
      window.location.href = "popup.html"; // or any other page
    }, 1000);
  });
});
