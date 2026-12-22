
import "dotenv/config";

// Get AI response from Groq
const getGroqResponse = async (message, signal) => {
  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: [
            {
              role: "user",
              content: message,
            },
          ],
        }),

        // Pass signal to cancel the Groq API request
        signal,
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || "Groq API request failed"
      );
    }

    return data.choices[0].message.content;

  } catch (error) {
    // Don't log cancellation as a normal API error
    if (error.name === "AbortError") {
      throw error;
    }

    console.log("Groq API Error:", error);
    throw error;
  }
};

export default getGroqResponse;
