const User = require('../Models/User');
const Transaction = require('../Models/Transaction');
const Payout = require('../Models/Payout');
const SystemSetting = require('../Models/SystemSetting');
const AuditLog = require('../Models/AuditLog');
const HazardReport = require('../Models/HazardReport');
const Broadcast = require('../Models/Broadcast');

async function _writeAudit(req, action, targetType, targetId, note = '') {
    try {
        await AuditLog.create({
            adminId: req.user?.userId || req.user?.id || null,
            adminEmail: req.user?.email || 'admin@arrowdrive.ng',
            action,
            targetType,
            targetId: String(targetId || ''),
            note: String(note || '').trim()
        });
    } catch (err) {
        console.error('[AuditLog] write failed:', err.message);
    }
}

async function _getOrCreateSettings() {
    let settings = await SystemSetting.findOne();
    if (!settings) {
        settings = await SystemSetting.create({});
    }
    return settings;
}

// 1. GET /api/admin/overview
const getAdminOverview = async (req, res) => {
    try {
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const [
            totalUsers,
            registeredUsers,
            adminAccounts,
            approvedProviders,
            pendingProviderRequests,
            activeJobs,
            totalHazards,
            urgentAlerts,
            completedTxAgg,
            monthlyTxAgg,
            pendingPayoutAgg,
            recentTrendAgg
        ] = await Promise.all([
            User.countDocuments({}),
            User.countDocuments({ role: { $ne: 'admin' } }),
            User.countDocuments({ role: 'admin' }),
            User.countDocuments({ providerStatus: 'approved', accountStatus: { $ne: 'suspended' } }),
            User.countDocuments({ providerStatus: 'pending' }),
            Transaction.countDocuments({ status: { $in: ['pending', 'active'] } }),
            HazardReport.countDocuments({ resolved: false }),
            HazardReport.countDocuments({ resolved: false, isUrgent: true }),
            Transaction.aggregate([
                { $match: { status: 'completed' } },
                {
                    $group: {
                        _id: null,
                        totalRevenueNgn: { $sum: '$amountNgn' },
                        platformCommissionNgn: { $sum: '$platformFeeNgn' }
                    }
                }
            ]),
            Transaction.aggregate([
                { $match: { status: 'completed', createdAt: { $gte: startOfMonth } } },
                {
                    $group: {
                        _id: null,
                        monthlyRevenueNgn: { $sum: '$amountNgn' }
                    }
                }
            ]),
            Payout.aggregate([
                { $match: { status: 'pending' } },
                {
                    $group: {
                        _id: null,
                        pendingPayoutsNgn: { $sum: '$amountNgn' }
                    }
                }
            ]),
            Transaction.aggregate([
                { $match: { status: 'completed' } },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
                        },
                        revenueNgn: { $sum: '$amountNgn' },
                        commissionNgn: { $sum: '$platformFeeNgn' },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { _id: 1 } },
                { $limit: 14 }
            ])
        ]);

        const totalRevenueNgn = completedTxAgg[0]?.totalRevenueNgn || 0;
        const platformCommissionNgn = completedTxAgg[0]?.platformCommissionNgn || 0;
        const monthlyRevenueNgn = monthlyTxAgg[0]?.monthlyRevenueNgn || 0;
        const pendingPayoutsNgn = pendingPayoutAgg[0]?.pendingPayoutsNgn || 0;

        const overviewPayload = {
            totalRevenueNgn,
            monthlyRevenueNgn,
            platformCommissionNgn,
            pendingPayoutsNgn,
            totalUsers,
            registeredUsers,
            adminAccounts,
            approvedProviders,
            pendingProviderRequests,
            activeJobs,
            totalHazards,
            urgentAlerts,
            trend: recentTrendAgg.map((d) => ({
                date: d._id,
                revenueNgn: d.revenueNgn,
                commissionNgn: d.commissionNgn,
                jobs: d.count
            }))
        };

        return res.status(200).json({
            success: true,
            totalUsers,
            registeredUsers,
            adminAccounts,
            approvedProviders,
            pendingProviderRequests,
            overview: overviewPayload
        });
    } catch (err) {
        console.error('getAdminOverview error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load admin overview' });
    }
};

// 2. GET /api/admin/revenue?range=7d|30d|90d|all
const getAdminRevenue = async (req, res) => {
    try {
        const range = String(req.query.range || '30d').toLowerCase();
        const match = {};
        if (range !== 'all') {
            const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
            const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
            match.createdAt = { $gte: since };
        }

        const [byDate, byCategory, topProviders, transactions] = await Promise.all([
            Transaction.aggregate([
                { $match: { ...match, status: 'completed' } },
                {
                    $group: {
                        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                        revenueNgn: { $sum: '$amountNgn' },
                        commissionNgn: { $sum: '$platformFeeNgn' }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            Transaction.aggregate([
                { $match: { ...match, status: 'completed' } },
                {
                    $group: {
                        _id: '$serviceCategory',
                        revenueNgn: { $sum: '$amountNgn' },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { revenueNgn: -1 } }
            ]),
            Transaction.aggregate([
                { $match: { ...match, status: 'completed', providerId: { $ne: null } } },
                {
                    $group: {
                        _id: '$providerId',
                        totalNetNgn: { $sum: '$providerNetNgn' },
                        totalGrossNgn: { $sum: '$amountNgn' },
                        jobsCount: { $sum: 1 }
                    }
                },
                { $sort: { totalGrossNgn: -1 } },
                { $limit: 10 },
                {
                    $lookup: {
                        from: 'users',
                        localField: '_id',
                        foreignField: '_id',
                        as: 'provider'
                    }
                },
                { $unwind: { path: '$provider', preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        providerId: '$_id',
                        providerName: '$provider.name',
                        serviceName: '$provider.providerProfile.serviceName',
                        totalNetNgn: 1,
                        totalGrossNgn: 1,
                        jobsCount: 1
                    }
                }
            ]),
            Transaction.find(match)
                .populate('userId', 'name email')
                .populate('providerId', 'name providerProfile.serviceName')
                .sort({ createdAt: -1 })
                .limit(100)
        ]);

        const totalRevenueNgn = byDate.reduce((sum, item) => sum + (item.revenueNgn || 0), 0);
        const totalCommissionNgn = byDate.reduce((sum, item) => sum + (item.commissionNgn || 0), 0);

        return res.status(200).json({
            success: true,
            range,
            totalRevenueNgn,
            totalCommissionNgn,
            byDate: byDate.map((d) => ({
                date: d._id,
                revenueNgn: d.revenueNgn,
                commissionNgn: d.commissionNgn
            })),
            byCategory: byCategory.map((c) => ({
                category: c._id || 'Other',
                revenueNgn: c.revenueNgn,
                count: c.count
            })),
            topProviders,
            transactions
        });
    } catch (err) {
        console.error('getAdminRevenue error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load revenue data' });
    }
};

// 3. GET /api/admin/payouts & PATCH /api/admin/payouts/:id
const listPayouts = async (req, res) => {
    try {
        const status = String(req.query.status || '').toLowerCase();
        const filter = status && status !== 'all' ? { status } : {};
        const payouts = await Payout.find(filter)
            .populate('providerId', 'name email providerProfile.serviceName')
            .sort({ requestedAt: -1 })
            .limit(100);
        return res.status(200).json({ success: true, payouts });
    } catch (err) {
        console.error('listPayouts error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load payouts' });
    }
};

const updatePayoutStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body || {};
        if (status !== 'paid' && status !== 'failed') {
            return res.status(400).json({
                success: false,
                message: 'Status must be "paid" or "failed".'
            });
        }

        const payout = await Payout.findByIdAndUpdate(
            id,
            { status, processedAt: new Date() },
            { new: true }
        ).populate('providerId', 'name email providerProfile.serviceName');

        if (!payout) {
            return res.status(404).json({ success: false, message: 'Payout not found' });
        }

        await _writeAudit(req, `PAYOUT_${status.toUpperCase()}`, 'Payout', payout._id, `Amount: ₦${payout.amountNgn}`);
        return res.status(200).json({ success: true, payout });
    } catch (err) {
        console.error('updatePayoutStatus error:', err);
        return res.status(500).json({ success: false, message: 'Failed to update payout' });
    }
};

// 4. GET /api/admin/jobs & PATCH /api/admin/jobs/:id
const listJobs = async (req, res) => {
    try {
        const status = String(req.query.status || '').toLowerCase();
        const filter = status && status !== 'all' ? { status } : {};
        const jobs = await Transaction.find(filter)
            .populate('userId', 'name email')
            .populate('providerId', 'name providerProfile.serviceName')
            .sort({ createdAt: -1 })
            .limit(100);
        return res.status(200).json({ success: true, jobs });
    } catch (err) {
        console.error('listJobs error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load jobs' });
    }
};

const updateJob = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, disputeNote } = req.body || {};
        const update = {};
        if (typeof status === 'string' && status.trim()) update.status = status.trim();
        if (typeof disputeNote === 'string') update.disputeNote = disputeNote.trim();

        const job = await Transaction.findByIdAndUpdate(id, update, { new: true })
            .populate('userId', 'name email')
            .populate('providerId', 'name providerProfile.serviceName');
        if (!job) {
            return res.status(404).json({ success: false, message: 'Job not found' });
        }

        await _writeAudit(req, 'JOB_UPDATED', 'Transaction', job._id, disputeNote || status || '');
        return res.status(200).json({ success: true, job });
    } catch (err) {
        console.error('updateJob error:', err);
        return res.status(500).json({ success: false, message: 'Failed to update job' });
    }
};

// 5. GET /api/admin/provider-requests?status=pending|approved|rejected|all
const listProviderRequests = async (req, res) => {
    try {
        const status = String(req.query.status || 'pending').toLowerCase();
        const filter =
            status === 'all'
                ? { providerStatus: { $in: ['pending', 'approved', 'rejected'] } }
                : { providerStatus: status };

        const requests = await User.find(filter)
            .select('-password -resetPasswordToken -resetPasswordExpires')
            .sort({ 'providerProfile.submittedAt': -1, updatedAt: -1 });

        return res.status(200).json({
            success: true,
            count: requests.length,
            requests
        });
    } catch (err) {
        console.error('listProviderRequests error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load provider requests' });
    }
};

// PATCH /api/admin/provider-requests/:userId
const reviewProviderRequest = async (req, res) => {
    try {
        const { userId } = req.params;
        const { action, reason, reviewNote } = req.body || {};

        if (action !== 'approve' && action !== 'reject') {
            return res.status(400).json({
                success: false,
                message: 'Action must be "approve" or "reject".'
            });
        }

        const user = await User.findById(userId).select(
            '-password -resetPasswordToken -resetPasswordExpires'
        );
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const note = String(reason || reviewNote || '').trim();
        user.providerStatus = action === 'approve' ? 'approved' : 'rejected';
        user.providerProfile = {
            ...(user.providerProfile ? user.providerProfile.toObject() : {}),
            reviewedAt: new Date(),
            reviewNote: note
        };
        await user.save();

        await _writeAudit(
            req,
            action === 'approve' ? 'PROVIDER_APPROVED' : 'PROVIDER_REJECTED',
            'User',
            user._id,
            note || user.providerProfile?.serviceName || user.email
        );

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
        return res.status(500).json({ success: false, message: 'Failed to review provider request' });
    }
};

// 6. GET /api/admin/providers & PATCH /api/admin/providers/:userId/status
const listApprovedProviders = async (req, res) => {
    try {
        const providers = await User.find({ providerStatus: 'approved' })
            .select('-password -resetPasswordToken -resetPasswordExpires')
            .sort({ updatedAt: -1 });
        return res.status(200).json({ success: true, providers });
    } catch (err) {
        console.error('listApprovedProviders error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load providers' });
    }
};

const updateProviderAccountStatus = async (req, res) => {
    try {
        const { userId } = req.params;
        const { action, reason } = req.body || {};
        const user = await User.findById(userId).select(
            '-password -resetPasswordToken -resetPasswordExpires'
        );
        if (!user) {
            return res.status(404).json({ success: false, message: 'Provider not found' });
        }

        if (action === 'suspend') {
            user.accountStatus = 'suspended';
        } else if (action === 'reactivate') {
            user.accountStatus = 'active';
        } else if (action === 'revoke') {
            user.providerStatus = 'rejected';
        } else if (action === 'verify') {
            user.providerStatus = 'approved';
            user.accountStatus = 'active';
        } else {
            return res.status(400).json({
                success: false,
                message: 'Action must be suspend, reactivate, verify, or revoke.'
            });
        }

        await user.save();
        await _writeAudit(req, `PROVIDER_${action.toUpperCase()}`, 'User', user._id, reason || user.email);
        return res.status(200).json({ success: true, user });
    } catch (err) {
        console.error('updateProviderAccountStatus error:', err);
        return res.status(500).json({ success: false, message: 'Failed to update provider status' });
    }
};

// 7. GET /api/admin/users, PATCH /api/admin/users/:userId, PATCH /api/admin/users/:userId/role
const listUsers = async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        const role = String(req.query.role || '').trim();
        const providerStatus = String(req.query.providerStatus || '').trim();
        const accountStatus = String(req.query.accountStatus || '').trim();

        const filter = {};
        if (role && role !== 'all') filter.role = role;
        if (providerStatus && providerStatus !== 'all') filter.providerStatus = providerStatus;
        if (accountStatus && accountStatus !== 'all') filter.accountStatus = accountStatus;
        if (q) {
            filter.$or = [
                { name: { $regex: q, $options: 'i' } },
                { email: { $regex: q, $options: 'i' } },
                { username: { $regex: q, $options: 'i' } }
            ];
        }

        const users = await User.find(filter)
            .select('-password -resetPasswordToken -resetPasswordExpires')
            .sort({ createdAt: -1 })
            .limit(200);

        return res.status(200).json({ success: true, users });
    } catch (err) {
        console.error('listUsers error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load users' });
    }
};

const updateUserStatus = async (req, res) => {
    try {
        const { userId } = req.params;
        const { accountStatus } = req.body || {};
        if (accountStatus !== 'active' && accountStatus !== 'suspended') {
            return res.status(400).json({
                success: false,
                message: 'accountStatus must be "active" or "suspended".'
            });
        }

        const user = await User.findByIdAndUpdate(
            userId,
            { accountStatus },
            { new: true }
        ).select('-password -resetPasswordToken -resetPasswordExpires');
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        await _writeAudit(
            req,
            accountStatus === 'suspended' ? 'USER_SUSPENDED' : 'USER_RESTORED',
            'User',
            user._id,
            user.email
        );
        return res.status(200).json({ success: true, user });
    } catch (err) {
        console.error('updateUserStatus error:', err);
        return res.status(500).json({ success: false, message: 'Failed to update user' });
    }
};

const updateUserRole = async (req, res) => {
    try {
        const { userId } = req.params;
        const { role } = req.body || {};
        if (role !== 'user' && role !== 'admin') {
            return res.status(400).json({
                success: false,
                message: 'role must be "user" or "admin".'
            });
        }

        const user = await User.findByIdAndUpdate(
            userId,
            { role },
            { new: true }
        ).select('-password -resetPasswordToken -resetPasswordExpires');
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        await _writeAudit(req, 'USER_ROLE_CHANGED', 'User', user._id, `${user.email} -> ${role}`);
        return res.status(200).json({ success: true, user });
    } catch (err) {
        console.error('updateUserRole error:', err);
        return res.status(500).json({ success: false, message: 'Failed to update user role' });
    }
};

// 8. Hazards & Community Moderation
const listHazards = async (req, res) => {
    try {
        const hazards = await HazardReport.find({})
            .sort({ resolved: 1, isUrgent: -1, createdAt: -1 })
            .limit(150);
        return res.status(200).json({ success: true, hazards });
    } catch (err) {
        console.error('listHazards error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load hazards' });
    }
};

const resolveHazard = async (req, res) => {
    try {
        const { id } = req.params;
        const hazard = await HazardReport.findByIdAndUpdate(
            id,
            {
                resolved: true,
                resolvedAt: new Date(),
                resolvedBy: req.user?.userId || null
            },
            { new: true }
        );
        if (!hazard) {
            return res.status(404).json({ success: false, message: 'Hazard report not found' });
        }

        await _writeAudit(req, 'HAZARD_RESOLVED', 'HazardReport', hazard._id, hazard.locationArea);
        return res.status(200).json({ success: true, hazard });
    } catch (err) {
        console.error('resolveHazard error:', err);
        return res.status(500).json({ success: false, message: 'Failed to resolve hazard' });
    }
};

const deleteHazard = async (req, res) => {
    try {
        const { id } = req.params;
        const hazard = await HazardReport.findByIdAndDelete(id);
        if (!hazard) {
            return res.status(404).json({ success: false, message: 'Hazard report not found' });
        }

        await _writeAudit(req, 'HAZARD_DELETED', 'HazardReport', id, hazard.content.slice(0, 60));
        return res.status(200).json({ success: true, message: 'Hazard deleted' });
    } catch (err) {
        console.error('deleteHazard error:', err);
        return res.status(500).json({ success: false, message: 'Failed to delete hazard' });
    }
};

// 9. Broadcast, Settings & Audit Logs
const createBroadcast = async (req, res) => {
    try {
        const { title, message, targetAudience, stateFilter } = req.body || {};
        if (!String(title || '').trim() || !String(message || '').trim()) {
            return res.status(400).json({
                success: false,
                message: 'Broadcast title and message are required.'
            });
        }

        const broadcast = await Broadcast.create({
            adminId: req.user?.userId || null,
            title: String(title).trim(),
            message: String(message).trim(),
            targetAudience: ['all', 'users', 'providers'].includes(targetAudience)
                ? targetAudience
                : 'all',
            stateFilter: String(stateFilter || 'All Nigeria').trim() || 'All Nigeria'
        });

        await _writeAudit(
            req,
            'BROADCAST_SENT',
            'Broadcast',
            broadcast._id,
            `${broadcast.title} (${broadcast.stateFilter})`
        );
        return res.status(201).json({ success: true, broadcast });
    } catch (err) {
        console.error('createBroadcast error:', err);
        return res.status(500).json({ success: false, message: 'Failed to send broadcast' });
    }
};

const getSettings = async (req, res) => {
    try {
        const settings = await _getOrCreateSettings();
        return res.status(200).json({ success: true, settings });
    } catch (err) {
        console.error('getSettings error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load settings' });
    }
};

const updateSettings = async (req, res) => {
    try {
        const settings = await _getOrCreateSettings();
        const {
            commissionRatePercent,
            maintenanceMode,
            allowNewProviderApplications,
            smartVoicePriceNgn
        } = req.body || {};

        if (typeof commissionRatePercent === 'number' && commissionRatePercent >= 0 && commissionRatePercent <= 50) {
            settings.commissionRatePercent = commissionRatePercent;
        }
        if (typeof maintenanceMode === 'boolean') {
            settings.maintenanceMode = maintenanceMode;
        }
        if (typeof allowNewProviderApplications === 'boolean') {
            settings.allowNewProviderApplications = allowNewProviderApplications;
        }
        if (typeof smartVoicePriceNgn === 'number' && smartVoicePriceNgn >= 0) {
            settings.smartVoicePriceNgn = smartVoicePriceNgn;
        }

        await settings.save();
        await _writeAudit(
            req,
            'SETTINGS_UPDATED',
            'SystemSetting',
            settings._id,
            `Commission=${settings.commissionRatePercent}%, Voice=₦${settings.smartVoicePriceNgn}, Maintenance=${settings.maintenanceMode}`
        );
        return res.status(200).json({ success: true, settings });
    } catch (err) {
        console.error('updateSettings error:', err);
        return res.status(500).json({ success: false, message: 'Failed to update settings' });
    }
};

const listAuditLogs = async (req, res) => {
    try {
        const logs = await AuditLog.find({})
            .sort({ createdAt: -1 })
            .limit(100);
        return res.status(200).json({ success: true, logs });
    } catch (err) {
        console.error('listAuditLogs error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load audit logs' });
    }
};

module.exports = {
    getAdminOverview,
    getAdminRevenue,
    listPayouts,
    updatePayoutStatus,
    listJobs,
    updateJob,
    listProviderRequests,
    reviewProviderRequest,
    listApprovedProviders,
    updateProviderAccountStatus,
    listUsers,
    updateUserStatus,
    updateUserRole,
    listHazards,
    resolveHazard,
    deleteHazard,
    createBroadcast,
    getSettings,
    updateSettings,
    listAuditLogs
};
