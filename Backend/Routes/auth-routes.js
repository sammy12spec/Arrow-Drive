const express = require('express');
const {
    registerUser,
    loginUser,
    checkAuth,
    forgotPassword,
    resetPassword,
    googleAuth,
    adminLogin,
    updateUserProfile
} = require('../Controller/auth-controller');
const { authMiddleware } = require('../Middleware/auth-middleware');
const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/google', googleAuth);
router.post('/admin-login', adminLogin);
router.get('/me', authMiddleware, checkAuth);
router.put('/profile', authMiddleware, updateUserProfile);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

module.exports = router;
