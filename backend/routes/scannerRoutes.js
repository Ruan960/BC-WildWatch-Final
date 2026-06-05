const express = require("express");
const multer = require("multer");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

async function askGemini(prompt, imageFile) {
  if (!GEMINI_API_KEY) {
    return null;
  }

  const base64Image = imageFile.buffer.toString("base64");

  const body = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: imageFile.mimetype,
              data: base64Image
            }
          }
        ]
      }
    ]
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Gemini error:", errorText);
    return null;
  }

  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
}

router.get("/predict", (req, res) => {
  res.json({
    success: true,
    message: "Scanner predict route is live. Use POST with an image file."
  });
});

router.post("/predict", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image uploaded."
      });
    }

    const prompt = `
You are an AI wildlife safety scanner for a campus safety website.
Look at the uploaded image and identify the animal or hazard.

Return ONLY valid JSON in this format:
{
  "prediction": "animal or hazard name",
  "confidence": "percentage estimate like 85%"
}

Do not include markdown.
`;

    const geminiText = await askGemini(prompt, req.file);

    if (geminiText) {
      try {
        const cleaned = geminiText.replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(cleaned);

        return res.json({
          prediction: parsed.prediction || "Unknown wildlife",
          confidence: parsed.confidence || "Unknown"
        });
      } catch (parseError) {
        console.error("Could not parse Gemini JSON:", geminiText);
      }
    }

    res.json({
      prediction: "Wildlife detected",
      confidence: "Demo mode"
    });
  } catch (error) {
    console.error("Predict error:", error);

    res.status(500).json({
      success: false,
      message: "Scanner prediction failed."
    });
  }
});

router.get("/gemini-feedback", (req, res) => {
  res.json({
    success: true,
    message: "Gemini feedback route is live. Use POST with image, prediction, and confidence."
  });
});

router.post("/gemini-feedback", upload.single("image"), async (req, res) => {
  try {
    const prediction = req.body.prediction || "Unknown wildlife";
    const confidence = req.body.confidence || "Unknown";

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image uploaded."
      });
    }

    const prompt = `
You are an AI campus wildlife safety assistant.

The scanner prediction is:
Prediction: ${prediction}
Confidence: ${confidence}

Look at the uploaded image and return ONLY valid JSON in this format:
{
  "name": "animal or hazard name",
  "danger_level": "Low, Medium, High, or Unknown",
  "description": "short safety description",
  "first_aid": "what the student should do if bitten, stung, or exposed"
}

Keep it short and practical.
Do not include markdown.
`;

    const geminiText = await askGemini(prompt, req.file);

    if (geminiText) {
      try {
        const cleaned = geminiText.replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(cleaned);

        return res.json({
          name: parsed.name || prediction,
          danger_level: parsed.danger_level || "Unknown",
          description: parsed.description || "Keep a safe distance and report the sighting.",
          first_aid: parsed.first_aid || "Move away safely and contact campus security."
        });
      } catch (parseError) {
        console.error("Could not parse Gemini feedback JSON:", geminiText);
      }
    }

    res.json({
      name: prediction,
      danger_level: "Unknown",
      description: "Keep a safe distance from the animal and do not try to touch or move it.",
      first_aid: "Move away safely, warn nearby people, and contact campus security."
    });
  } catch (error) {
    console.error("Gemini feedback error:", error);

    res.status(500).json({
      success: false,
      message: "Gemini feedback failed."
    });
  }
});

module.exports = router;