const express = require('express');
const {authMiddleware} = require('../Middleware/auth-middleware')
const router = express.Router();

router.get('/welcome', authMiddleware, (req, res) => {
    const {email, userId, role}= req.user || req.userInfo || {};
    res.json({
        message:'Welcometo homepage',
        user:{
            _id: userId, 
            email,
            role
        }
    })
})

module.exports = router;