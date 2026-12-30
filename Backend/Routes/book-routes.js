const express = require('express');
const {getBooksBySearching,
       getAllBooks,
       getLibraryBooks,
       addToLibrary,
       removeFromLibrary,
       fetchReadBooks,
       addToReadHistory} = require('../Controller/book-controller');
const router = express.Router();

router.get('/search', getBooksBySearching);
router.get('/get', getAllBooks);
router.get('/library', getLibraryBooks);
router.post('/library/add/:bookId', addToLibrary);
router.delete('/library/delete/:bookId', removeFromLibrary);
router.get('/read-books', fetchReadBooks);
router.post('/read-books/add/:bookId', addToReadHistory);

module.exports = router;