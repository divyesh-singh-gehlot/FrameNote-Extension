async function generateNotesWithGemini(apiKey, transcript) {
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=" + apiKey;

  const prompt = `
You are a helpful academic assistant. Convert following video transcript into high quality structured notes in paragraphs.

Transcript:
${transcript}
`;

  const body = {
    contents: [
      {
        parts: [{ text: prompt }]
      }
    ]
  };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
  const errorData = await res.json();
  console.error("Gemini API error details:", errorData);
  throw new Error(errorData.error?.message || "Unknown Gemini API error");
}

  console.log(transcript)
  
  const data = await res.json();
  console.log(data)
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "No response from Gemini.";
}
