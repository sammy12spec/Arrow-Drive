const mongoose = require('mongoose');

const connectToDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Successfully connected to MONGODB! 🎉");
    } catch (error) {
        console.error('Error connecting to MONGODB:', error);
    }
}

module.exports = connectToDB;