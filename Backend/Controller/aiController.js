const { OpenAI } = require('openai');
const axios = require('axios');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const searchGoogleBooks = async (req, res) => {
  const { query } = req.body;
  try {
    const response = await axios.get(`https://www.googleapis.com/books/v1/volumes?q=${query}&key=${process.env.GOOGLE_BOOKS_API_KEY}`);
    res.json(response.data.items || []);
  } catch (error) {
    res.status(500).json({ message: "Google Books Search Failed" });
  }
};

const generateBookContent = async (req, res) => {
  const { prompt } = req.body;
  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4",
      messages: [{ role: "user", content: `Write a book chapter based on this: ${prompt}` }],
    });
    res.json({ content: completion.choices[0].message.content });
  } catch (error) {
    res.status(500).json({ message: "AI Generation Failed" });
  }
};

module.exports = { searchGoogleBooks, generateBookContent };