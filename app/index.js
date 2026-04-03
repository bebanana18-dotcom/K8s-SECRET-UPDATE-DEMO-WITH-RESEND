const express = require("express");
const { Resend } = require("resend");
const fs = require("fs");

const app = express();
app.use(express.json());

const SECRET_MODE = process.env.SECRET_MODE || "env"; // "env" or "volume"
const VOLUME_PATH = "/etc/secrets/RESEND_API_KEY";
const TO_EMAIL = process.env.TO_EMAIL || "test@example.com";

function getApiKey() {
  if (SECRET_MODE === "volume") {
    try {
      return fs.readFileSync(VOLUME_PATH, "utf8").trim();
    } catch (err) {
      return null;
    }
  }

  return process.env.RESEND_API_KEY || null;
}

app.get("/health", (req, res) => {
  const apiKey = getApiKey();

  res.json({
    ok: true,
    mode: SECRET_MODE,
    apiKeyLoaded: !!apiKey,
    apiKeyPreview: apiKey ? `${apiKey.slice(0, 6)}...` : "NOT LOADED",
    timestamp: new Date().toISOString(),
  });
});

app.post("/send-email", async (req, res) => {
  const apiKey = getApiKey();

  if (!apiKey) {
    return res.status(500).json({
      success: false,
      mode: SECRET_MODE,
      error: "API key not found. Secret may be missing.",
    });
  }

  const resend = new Resend(apiKey);

  try {
    const { data, error } = await resend.emails.send({
      from: "onboarding@resend.dev",
      to: TO_EMAIL,
      subject: `[${SECRET_MODE.toUpperCase()} mode] K8s Secret Demo Email`,
      html: `
        <h2>K8s Secret Demo</h2>
        <p>Mode: <strong>${SECRET_MODE}</strong></p>
        <p>API key source: <strong>${
          SECRET_MODE === "volume" ? "mounted secret volume" : "environment variable"
        }</strong></p>
        <p>Sent at: ${new Date().toISOString()}</p>
      `,
    });

    if (error) {
      return res.status(422).json({
        success: false,
        mode: SECRET_MODE,
        error: error.message,
        apiKeyPreview: `${apiKey.slice(0, 6)}...`,
        hint:
          SECRET_MODE === "env"
            ? "Update the Secret and restart the env deployment."
            : "Update the Secret and wait for the mounted file to refresh.",
      });
    }

    return res.json({
      success: true,
      mode: SECRET_MODE,
      emailId: data?.id || null,
      apiKeyPreview: `${apiKey.slice(0, 6)}...`,
      message: "Email sent successfully!",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      mode: SECRET_MODE,
      error: err.message,
      apiKeyPreview: `${apiKey.slice(0, 6)}...`,
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`[${SECRET_MODE.toUpperCase()} MODE] Server running on port ${PORT}`);
  console.log(
    `API Key source: ${
      SECRET_MODE === "volume" ? VOLUME_PATH : "process.env.RESEND_API_KEY"
    }`
  );
});
