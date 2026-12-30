const Book = require('../Models/Book');

const getBooksBySearching = async (req, res) => {
    try {
        const { search, moods } = req.query;
        let queryObject = {};
        if (search) {
            queryObject.$or = [
                { title: { $regex: search, $options: 'i' } },
                { author: { $regex: search, $options: 'i' } },
                { tags: { $regex: search, $options: 'i' } }
            ];
        }
        if (moods) {
            const moodArray = moods.split(',');
            queryObject.mood = { $in: moodArray }; 
        }
        const books = await Book.find(queryObject).sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            message: 'Books fetched successfully',
            library: books
        });
    } catch (e) {
        console.log(e);
        res.status(500).json({
            success: false,
            message: 'Something went wrong internally. Please try again!'
        });
    }
}
const getAllBooks = async (req, res) => {
    try{
        const allBooks = await Book.find();
        if(allBooks?.Length > 0){
            res.status(200).json({
                success: true,
                message: 'Book successsfully fetched',
                library:allBooks
            })
        }else{
            res.status(404).json({
                success: false,
                message:'No book found in collection'
            })
        }
    }catch(e){
        console.log(error);
        res.status(500).json({
            success: false,
            message:'Something went wrong internally. Please try again!'
        })
    }
}

const getLibraryBooks = async (req, res) => {
    try{
        const userWithLibrary = await User.findById(req.user.id)
        .populate({
            path: 'library',
            select: 'title author coverImage rating readerCount tags status',
            options: {sort: {createdAt: -1}}
        });
        if(!userWithLibrary){
            return res.status(404).json({
                success: false,
                message: 'User not found'
            })
        }else{
            res.status(200).json({
                success: true,
                message: 'Library books fetched successfully',
                library: userWithLibrary.library
            })
        }
    }catch(e){
        console.log(error);
        res.status(500).json({
            success: false,
            message:'Something went wrong internally. Please try again!'
        })
    }
}

const addToLibrary = async (req, res) => {
    try{
        const {bookId} = req.params;
        const updatedUser = await User.findByIdAndUpdate(
            req.user.id,
            {$addToSet: {library: bookId}},
            {new: true}
        ).populate('library');
        if(!updatedUser){
            return res.status(404).json({
                success: false,
                message: "Couldn't add to library."
            })
        }else{
            res.status(200).json({
                success: true,
                message: 'Book added to library successfully',
                library: updatedUser.library
            })
        }
    }catch(e){
        console.log(error);
        res.status(500).json({
            success: false,
            message:'Something went wrong internally. Please try again!'
        })
    }
}

const removeFromLibrary = async (req, res) => {
    try{
        const {bookId} = req.params;
        const updatedUser = await User.findByIdAndUpdate(
            req.user.id,
            {$pull: {library: bookId}},
            {new: true}
        ).populate('library');
        if(!updatedUser){
            return res.status(404).json({
              success: false,
              message: "Couldn't remove from library."  
            })
        }else{
            res.status(200).json({
                success: true,
                message: "Book removed successfully",
                library: updatedUser.library
            })
        }
    }catch(e){
        console.log(error);
        res.status(500).json({
            success: false,
            message:'Something went wrong internally. Please try again!'
        })
    }
}

const fetchReadBooks = async (req, res) => {
    try{
        const userWithHistory = await User.findById(req.user.id)
      .populate({
        path: 'readingHistory',
        select: 'title author coverImage rating tags',
        options: { sort: { updatedAt: -1 } } 
      });

    if (!userWithHistory) {
      return res.status(404).json({ 
        success: false,
        message: "User not found" });
    }

    res.status(200).json({
        success: true,
        message: 'Read books fetched successfully',
        library: userWithHistory.readingHistory
    });
    }catch(e){
        console.log(error);
        res.status(500).json({
            success: false,
            message:'Something went wrong internally. Please try again!'
        })
    }
}

const addToReadHistory = async (req, res) => {
    try{
        const {bookId} = req.params;
        const addingToReadHistory = await User.findByIdAndUpdate(
            req.user.id,
            {$addToSet: {readingHistory: bookId}},
            {new: true}
        );
        if(!addingToReadHistory){
            return res.status(404).json({
                success: false,
                message: "Couldn't add to read history"
            })   
        }else{
            res.status(200).json({ 
            success: true,
            message: "Added to reading history",
            historyCount: addingToReadHistory.readingHistory.length
            })
        }
    }catch(e){
        console.log(error);
        res.status(500).json({
            success: false,
            message:'Something went wrong internally. Please try again!'
        })
    }
}


module.exports = {getBooksBySearching,
                  getAllBooks,
                  getLibraryBooks,
                  addToLibrary,
                  removeFromLibrary,
                  fetchReadBooks,
                  addToReadHistory,
}