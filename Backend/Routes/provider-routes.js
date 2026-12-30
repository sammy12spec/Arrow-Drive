const express = require('express');
const {
    applyAsProvider,
    getMyProviderProfile,
    updateProviderProfile
} = require('../Controller/provider-controller');
const { authMiddleware } = require('../Middleware/auth-middleware');

const router = express.Router();

router.post('/apply', authMiddleware, applyAsProvider);
router.get('/me', authMiddleware, getMyProviderProfile);
router.put('/profile', authMiddleware, updateProviderProfile);

module.exports = router;
