const User = require('../Models/User');

function formatNairaLabel(price) {
    const num = Number(price);
    if (!Number.isFinite(num) || num < 0) return '₦0';
    return `₦${Math.round(num).toLocaleString('en-NG')}`;
}

// POST /api/providers/apply (authenticated user)
const applyAsProvider = async (req, res) => {
    try {
        const userId = req.user && (req.user.userId || req.user.id || req.user._id);
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: 'Authenticated user required'
            });
        }

        const {
            serviceCategories,
            serviceName,
            servicesOffered,
            serviceArea,
            availability,
            phone,
            whatsapp,
            yearsExperience,
            proofUrl
        } = req.body || {};

        const cleanCategories = Array.isArray(serviceCategories)
            ? serviceCategories.map((s) => String(s).trim()).filter(Boolean)
            : [];
        const cleanOffered = Array.isArray(servicesOffered)
            ? servicesOffered.map((s) => String(s).trim()).filter(Boolean)
            : [];
        const cleanName = String(serviceName || '').trim();
        const cleanArea = String(serviceArea || '').trim();
        const cleanPhone = String(phone || '').trim();

        if (cleanCategories.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please select at least one service category.'
            });
        }
        if (!cleanName || !cleanArea || !cleanPhone) {
            return res.status(400).json({
                success: false,
                message: 'Service name, service area, and phone number are required.'
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const cleanAvailability = String(availability || '24/7').trim() || '24/7';
        user.providerStatus = 'pending';
        user.providerProfile = {
            ...(user.providerProfile ? user.providerProfile.toObject() : {}),
            serviceCategories: cleanCategories,
            serviceName: cleanName,
            servicesOffered: cleanOffered,
            serviceArea: cleanArea,
            availability: cleanAvailability,
            phone: cleanPhone,
            whatsapp: String(whatsapp || '').trim(),
            yearsExperience: String(yearsExperience || '').trim(),
            proofUrl: String(proofUrl || '').trim(),
            workingHours: {
                days: 'Mon-Sun',
                hours: cleanAvailability
            },
            submittedAt: new Date()
        };

        await user.save();

        console.log(
            `[ProviderApplication] New request queued for admin review: user=${user.email} (${cleanName}, ${cleanArea})`
        );

        return res.status(200).json({
            success: true,
            message: 'Registration submitted. Your application is pending admin review.',
            providerStatus: user.providerStatus,
            providerProfile: user.providerProfile
        });
    } catch (err) {
        console.error('applyAsProvider error:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to submit provider application'
        });
    }
};

// GET /api/providers/me (authenticated user)
const getMyProviderProfile = async (req, res) => {
    try {
        const userId = req.user && (req.user.userId || req.user.id || req.user._id);
        const user = await User.findById(userId).select(
            '-password -resetPasswordToken -resetPasswordExpires'
        );
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        return res.status(200).json({
            success: true,
            providerStatus: user.providerStatus || 'none',
            providerProfile: user.providerProfile || {},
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
    } catch (err) {
        console.error('getMyProviderProfile error:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to load provider status'
        });
    }
};

// PUT /api/providers/profile (approved provider only)
const updateProviderProfile = async (req, res) => {
    try {
        const userId = req.user && (req.user.userId || req.user.id || req.user._id);
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        if (user.providerStatus !== 'approved') {
            return res.status(403).json({
                success: false,
                message: 'Only approved service providers can edit their service profile.'
            });
        }

        const {
            bio,
            serviceName,
            servicesWithPricing,
            workingHours
        } = req.body || {};

        const current = user.providerProfile
            ? user.providerProfile.toObject()
            : {};

        if (typeof bio === 'string') {
            current.bio = bio.trim();
        }
        if (typeof serviceName === 'string' && serviceName.trim()) {
            current.serviceName = serviceName.trim();
        }
        if (Array.isArray(servicesWithPricing)) {
            current.servicesWithPricing = servicesWithPricing
                .map((item) => {
                    const name = String((item && item.name) || '').trim();
                    const rawPrice = Number(item && item.price);
                    const durationOrTime = String(
                        (item && item.durationOrTime) || ''
                    ).trim();
                    if (!name || !Number.isFinite(rawPrice) || rawPrice < 0 || !durationOrTime) {
                        return null;
                    }
                    return {
                        name,
                        price: rawPrice,
                        priceLabel:
                            String((item && item.priceLabel) || '').trim() ||
                            formatNairaLabel(rawPrice),
                        durationOrTime
                    };
                })
                .filter(Boolean);
        }
        if (workingHours && typeof workingHours === 'object') {
            current.workingHours = {
                days: String(workingHours.days || current.workingHours?.days || 'Mon-Sun').trim(),
                hours: String(workingHours.hours || current.workingHours?.hours || '24/7').trim()
            };
        }

        user.providerProfile = current;
        await user.save();

        return res.status(200).json({
            success: true,
            message: 'Service profile updated successfully',
            providerStatus: user.providerStatus,
            providerProfile: user.providerProfile
        });
    } catch (err) {
        console.error('updateProviderProfile error:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to update provider profile'
        });
    }
};

// GET /api/admin/provider-requests (admin-only)
const listPendingProviderRequests = async (req, res) => {
    try {
        const requests = await User.find({ providerStatus: 'pending' })
            .select('-password -resetPasswordToken -resetPasswordExpires')
            .sort({ 'providerProfile.submittedAt': -1 });

        return res.status(200).json({
            success: true,
            count: requests.length,
            requests
        });
    } catch (err) {
        console.error('listPendingProviderRequests error:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch pending provider requests'
        });
    }
};

// PATCH /api/admin/provider-requests/:userId (admin-only)
const reviewProviderRequest = async (req, res) => {
    try {
        const { userId } = req.params;
        const { action, reviewNote } = req.body || {};

        if (action !== 'approve' && action !== 'reject') {
            return res.status(400).json({
                success: false,
                message: 'Action must be either "approve" or "reject".'
            });
        }

        const user = await User.findById(userId).select(
            '-password -resetPasswordToken -resetPasswordExpires'
        );
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        user.providerStatus = action === 'approve' ? 'approved' : 'rejected';
        user.providerProfile = {
            ...(user.providerProfile ? user.providerProfile.toObject() : {}),
            reviewedAt: new Date(),
            reviewNote: String(reviewNote || '').trim()
        };

        await user.save();

        return res.status(200).json({
            success: true,
            message:
                action === 'approve'
                    ? 'Provider request approved.'
                    : 'Provider request rejected.',
            user
        });
    } catch (err) {
        console.error('reviewProviderRequest error:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to review provider request'
        });
    }
};

module.exports = {
    applyAsProvider,
    getMyProviderProfile,
    updateProviderProfile,
    listPendingProviderRequests,
    reviewProviderRequest
};
