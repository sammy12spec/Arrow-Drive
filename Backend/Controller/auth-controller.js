const crypto = require('crypto');
const User = require('../Models/User');
const AuditLog = require('../Models/AuditLog');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Resend } = require('resend');
const { OAuth2Client } = require('google-auth-library');

// 1. Register User
const registerUser = async (req, res) => {
    try {
        const { name, username, email, password, role } = req.body;
        
        const checkExistingUser = await User.findOne({ 
            $or: [{ email }, { username }] 
        });

        if (checkExistingUser) {
            const isUsernameTaken = checkExistingUser.username === username;
            return res.status(400).json({
                success: false,
                message: isUsernameTaken 
                    ? 'Username is already taken. Try another.' 
                    : 'Email already exists. Try logging in.'
            });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newlyCreatedUser = new User({
            name,
            username,
            email,
            password: hashedPassword,
            role: role || 'user'
        });

        await newlyCreatedUser.save();

        const token = jwt.sign({
            userId: newlyCreatedUser._id,
            email: newlyCreatedUser.email,
            role: newlyCreatedUser.role
        }, (process.env.JWT_SECRET_KEY || 'temporary_secret_for_testing'), 
        { expiresIn: '1h' });

        return res.status(201).json({
            success: true,
            message: 'User registration successful',
            token,
            user: {
                _id: newlyCreatedUser._id,
                name: newlyCreatedUser.name,
                username: newlyCreatedUser.username,
                email: newlyCreatedUser.email,
                role: newlyCreatedUser.role,
                avatarUrl: newlyCreatedUser.avatarUrl || '',
                providerStatus: newlyCreatedUser.providerStatus || 'none'
            }
        });

    } catch (e) {
        console.log("Registration Error:", e);

        if (e.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'Username or Email already exists.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Something went wrong internally'
        });
    }
};

// 2. Login User
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        
        if (!user) {
            return res.status(400).json({
                success: false,
                message: "User doesn't exist"
            });
        }

        if (!user.password) {
            return res.status(400).json({
                success: false,
                message: 'This account uses social sign-in. Please continue with Google.'
            });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const token = jwt.sign({
            userId: user._id,
            email: user.email,
            role: user.role
        }, (process.env.JWT_SECRET_KEY || 'temporary_secret_for_testing'), 
        { expiresIn: '1h' });

        res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                _id: user._id,
                name: user.name,
                username: user.username, 
                email: user.email,
                role: user.role,
                avatarUrl: user.avatarUrl || '',
                providerStatus: user.providerStatus || 'none'
            }
        });
    } catch (e) {
        console.log(e);
        res.status(500).json({
            success: false,
            message: 'Something went wrong internally'
        });
    }
};

// 3. Check Auth Status
const checkAuth = async (req, res) => {
    try {
        const user = await User.findById(req.user.id || req.user.userId).select('-password');
        if (!user) {
            return res.status(404).json({
                success: false, 
                message: 'User not found' 
            });
        }
        res.status(200).json({
            success: true,
            user: {
                _id: user._id,
                name: user.name,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// 4. Forgot Password (Sends 6-digit code via Resend)
const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User with this email does not exist."
            });
        }

        // Initialize Resend safely inside the function execution
        const apiKey = process.env.RESEND_API_KEY;
        if (!apiKey) {
            return res.status(500).json({
                success: false,
                message: "Resend API key is missing in server environment."
            });
        }
        const resend = new Resend(apiKey);

       // Generate a random 4-digit code
        const resetCode = Math.floor(1000 + Math.random() * 9000).toString();

        // Set token expiration (15 minutes from now)
        user.resetPasswordToken = resetCode;
        user.resetPasswordExpires = Date.now() + 15 * 60 * 1000; 

        await user.save();

        // Send email using Resend
        const { data, error } = await resend.emails.send({
            from: 'ArrowDrive <onboarding@resend.dev>',
            to: [user.email],
            subject: 'Password Reset Code - ArrowDrive',
          html: `
                <div style="font-family: Arial, sans-serif; padding: 20px;">
                    <h2>Password Reset Request</h2>
                    <p>Hello <strong>${user.name}</strong>,</p>
                    <p>You requested a password reset for your ArrowDrive account. Use the 4-digit code below to reset your password:</p>
                    <div style="background: #f4f4f4; padding: 15px; font-size: 24px; font-weight: bold; text-align: center; letter-spacing: 5px; margin: 20px 0;">
                        ${resetCode}
                    </div>
                    <p>This code will expire in <strong>15 minutes</strong>.</p>
                    <p>If you didn't request this, you can safely ignore this email.</p>
                </div>
            `
        });

        if (error) {
            console.error("Resend API Error:", error);
            return res.status(500).json({
                success: false,
                message: "Failed to send reset email."
            });
        }

        res.status(200).json({
            success: true,
            message: "Password reset code sent to your email successfully! ✉️"
        });

    } catch (error) {
        console.log("Forgot Password Error:", error);
        res.status(500).json({
            success: false,
            message: "Something went wrong internally while sending email"
        });
    }
};

// 5. Reset Password (Verifies code and updates password)
const resetPassword = async (req, res) => {
    try {
        const { token, newPassword } = req.body;

        if (!token || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "Reset code and new password are required."
            });
        }

        const user = await User.findOne({
            resetPasswordToken: token,
            resetPasswordExpires: { $gt: Date.now() } // Ensure token hasn't expired
        });

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired password reset code."
            });
        }

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(newPassword, salt);

        // Clear the reset fields
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;

        await user.save();

        res.status(200).json({
            success: true,
            message: "Password reset successful! You can now log in with your new password."
        });

    } catch (error) {
        console.log("Reset Password Error:", error);
        res.status(500).json({
            success: false,
            message: "Something went wrong internally"
        });
    }
};

// 6. Google OAuth Sign-In (POST /api/auth/google)
const googleAuth = async (req, res) => {
    try {
        const { idToken, accessToken } = req.body || {};
        const trimmedIdToken = typeof idToken === 'string' ? idToken.trim() : '';
        const trimmedAccessToken = typeof accessToken === 'string' ? accessToken.trim() : '';

        if (!trimmedIdToken && !trimmedAccessToken) {
            return res.status(400).json({
                success: false,
                message: 'A Google idToken or accessToken is required.'
            });
        }

        let payload;
        if (trimmedIdToken) {
            const googleClientId = process.env.GOOGLE_CLIENT_ID;
            if (!googleClientId) {
                return res.status(400).json({
                    success: false,
                    message: 'GOOGLE_CLIENT_ID is not configured on the server.'
                });
            }

            const client = new OAuth2Client(googleClientId);
            try {
                const ticket = await client.verifyIdToken({
                    idToken: trimmedIdToken,
                    audience: googleClientId
                });
                payload = ticket.getPayload();
            } catch (verifyErr) {
                console.log('Google Token Verification Error:', verifyErr.message);
                return res.status(401).json({
                    success: false,
                    message: 'Invalid or expired Google ID token.'
                });
            }
        } else {
            // Flutter Web fallback: verify accessToken via Google OAuth2 userinfo endpoint
            try {
                const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                    headers: {
                        Authorization: `Bearer ${trimmedAccessToken}`
                    }
                });
                if (!userInfoRes.ok) {
                    return res.status(401).json({
                        success: false,
                        message: 'Invalid or expired Google access token.'
                    });
                }
                payload = await userInfoRes.json();
            } catch (fetchErr) {
                console.log('Google UserInfo Fetch Error:', fetchErr.message);
                return res.status(401).json({
                    success: false,
                    message: 'Failed to verify Google access token.'
                });
            }
        }

        if (!payload || !payload.sub || !payload.email) {
            return res.status(401).json({
                success: false,
                message: 'Google account payload is missing required details.'
            });
        }

        if (!payload.email_verified) {
            return res.status(401).json({
                success: false,
                message: 'Google email address is not verified.'
            });
        }

        const { sub, email, name, picture } = payload;
        const normalizedEmail = email.toLowerCase().trim();
        const displayName = (name && name.trim()) || normalizedEmail.split('@')[0];

        let user = await User.findOne({
            $or: [{ googleId: sub }, { email: normalizedEmail }]
        });

        if (user) {
            let needsSave = false;
            if (!user.googleId) {
                user.googleId = sub;
                needsSave = true;
            }
            if (picture && !user.avatarUrl) {
                user.avatarUrl = picture;
                needsSave = true;
            }
            if (needsSave) {
                await user.save();
            }
        } else {
            const baseUsername = normalizedEmail
                .split('@')[0]
                .replace(/[^a-z0-9_]/gi, '')
                .toLowerCase() || 'driver';
            let candidateUsername = baseUsername;
            let suffix = 1;
            while (await User.findOne({ username: candidateUsername })) {
                candidateUsername = `${baseUsername}${suffix}`;
                suffix += 1;
            }

            user = new User({
                name: displayName,
                email: normalizedEmail,
                username: candidateUsername,
                authProvider: 'google',
                googleId: sub,
                avatarUrl: picture || undefined,
                role: 'user'
            });
            await user.save();
        }

        const token = jwt.sign(
            {
                userId: user._id,
                email: user.email,
                role: user.role || 'user'
            },
            process.env.JWT_SECRET_KEY || 'temporary_secret_for_testing',
            { expiresIn: '1h' }
        );

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                _id: user._id,
                name: user.name,
                username: user.username,
                email: user.email,
                role: user.role || 'user',
                avatarUrl: user.avatarUrl,
                providerStatus: user.providerStatus || 'none'
            }
        });
    } catch (e) {
        console.log('Google Auth Error:', e);
        return res.status(500).json({
            success: false,
            message: 'Something went wrong internally'
        });
    }
};

// In-memory brute-force protection for Admin Passkey sign-in
const _adminAttempts = new Map();
const _ADMIN_WINDOW_MS = 15 * 60 * 1000;
const _ADMIN_MAX_ATTEMPTS = 8;

async function _verifyAdminPasskey(submitted, configured) {
    if (!submitted || !configured) return false;
    if (configured.startsWith('$2a$') || configured.startsWith('$2b$')) {
        return bcrypt.compare(submitted, configured);
    }
    const a = Buffer.from(submitted, 'utf8');
    const b = Buffer.from(configured, 'utf8');
    if (a.length !== b.length) {
        // Constant-time dummy comparison so response time doesn't leak length
        crypto.timingSafeEqual(
            crypto.createHash('sha256').update(a).digest(),
            crypto.createHash('sha256').update(b).digest()
        );
        return false;
    }
    return crypto.timingSafeEqual(a, b);
}

// 7. Admin Passkey Login (POST /api/auth/admin-login)
const adminLogin = async (req, res) => {
    try {
        const ip = req.ip || req.headers['x-forwarded-for'] || 'local';
        const now = Date.now();
        const entry = _adminAttempts.get(ip) || { count: 0, resetAt: now + _ADMIN_WINDOW_MS };
        if (now > entry.resetAt) {
            entry.count = 0;
            entry.resetAt = now + _ADMIN_WINDOW_MS;
        }
        if (entry.count >= _ADMIN_MAX_ATTEMPTS) {
            return res.status(429).json({
                success: false,
                message: 'Too many failed admin attempts. Please wait 15 minutes and try again.'
            });
        }

        const configuredPasskey = (process.env.ADMIN_PASSKEY || '').trim();
        if (!configuredPasskey) {
            return res.status(503).json({
                success: false,
                message: 'Admin passkey is not configured on the server (.env ADMIN_PASSKEY).'
            });
        }

        const { passkey } = req.body || {};
        const submittedPasskey = String(passkey || '').trim();

        const valid = await _verifyAdminPasskey(submittedPasskey, configuredPasskey);
        if (!valid) {
            entry.count += 1;
            _adminAttempts.set(ip, entry);
            // Small delay to slow brute-force attempts
            await new Promise((resolve) => setTimeout(resolve, 400));
            return res.status(401).json({
                success: false,
                message: 'Invalid admin passkey'
            });
        }

        _adminAttempts.delete(ip);

        // Locate existing authenticated session, existing admin user, or create dedicated admin record
        let adminUser = null;
        const authHeader = req.headers['authorization'] || req.header('Authorization');
        const existingToken = authHeader && authHeader.split(' ')[1];
        const secret =
            process.env.JWT_SECRET ||
            process.env.JWT_SECRET_KEY ||
            'temporary_secret_for_testing';

        if (existingToken) {
            try {
                const decoded = jwt.verify(existingToken, secret);
                const existingId = decoded.userId || decoded.id || decoded._id;
                if (existingId) {
                    adminUser = await User.findById(existingId);
                }
            } catch (_) {}
        }

        if (!adminUser) {
            adminUser = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 });
        }

        if (adminUser) {
            if (adminUser.role !== 'admin') {
                adminUser.role = 'admin';
                await adminUser.save();
            }
        } else {
            const targetEmail = 'admin@arrowdrive.ng';
            adminUser = await User.findOne({ email: targetEmail });
            if (!adminUser) {
                const randomPassword = await bcrypt.hash(
                    crypto.randomBytes(24).toString('hex'),
                    10
                );
                adminUser = await User.create({
                    name: 'ArrowDrive Admin',
                    username: 'arrowdrive_admin',
                    email: targetEmail,
                    password: randomPassword,
                    authProvider: 'local',
                    role: 'admin',
                    accountStatus: 'active'
                });
            } else if (adminUser.role !== 'admin') {
                adminUser.role = 'admin';
                await adminUser.save();
            }
        }

        const token = jwt.sign(
            {
                userId: adminUser._id,
                email: adminUser.email,
                role: 'admin',
                isAdmin: true
            },
            secret,
            { expiresIn: '12h' }
        );

        await AuditLog.create({
            adminId: adminUser._id,
            adminEmail: adminUser.email,
            action: 'ADMIN_LOGIN',
            targetType: 'Session',
            targetId: String(adminUser._id),
            note: 'Authenticated via admin passkey'
        }).catch(() => {});

        return res.status(200).json({
            success: true,
            message: 'Admin login successful',
            token,
            isAdmin: true,
            user: {
                _id: adminUser._id,
                name: adminUser.name,
                username: adminUser.username,
                email: adminUser.email,
                role: 'admin',
                providerStatus: adminUser.providerStatus || 'none'
            }
        });
    } catch (e) {
        console.error('Admin Login Error:', e);
        return res.status(500).json({
            success: false,
            message: 'Failed to authenticate admin session'
        });
    }
};

// 8. Update Authenticated User Profile / Avatar (PUT /api/auth/profile)
const updateUserProfile = async (req, res) => {
    try {
        const userId = req.user && (req.user.userId || req.user.id || req.user._id);
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        const { name, username, avatarUrl } = req.body || {};
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        if (typeof name === 'string' && name.trim().length > 0) {
            user.name = name.trim();
        }
        if (typeof username === 'string' && username.trim().length > 0) {
            const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();
            if (cleanUsername !== user.username) {
                const existing = await User.findOne({ username: cleanUsername, _id: { $ne: user._id } });
                if (existing) {
                    return res.status(400).json({
                        success: false,
                        message: 'Username is already taken.'
                    });
                }
                user.username = cleanUsername;
            }
        }
        if (typeof avatarUrl === 'string') {
            const trimmedAvatar = avatarUrl.trim();
            if (
                trimmedAvatar === '' ||
                trimmedAvatar.startsWith('data:image/') ||
                trimmedAvatar.startsWith('https://') ||
                trimmedAvatar.startsWith('http://')
            ) {
                user.avatarUrl = trimmedAvatar;
            }
        }

        await user.save();

        return res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            user: {
                _id: user._id,
                name: user.name,
                username: user.username,
                email: user.email,
                role: user.role || 'user',
                avatarUrl: user.avatarUrl || '',
                providerStatus: user.providerStatus || 'none'
            }
        });
    } catch (e) {
        console.error('updateUserProfile error:', e);
        return res.status(500).json({
            success: false,
            message: 'Failed to update profile'
        });
    }
};

module.exports = {
    registerUser,
    loginUser,
    checkAuth,
    forgotPassword,
    resetPassword,
    googleAuth,
    adminLogin,
    updateUserProfile
};