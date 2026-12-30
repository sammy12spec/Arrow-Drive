const express = require('express');
const {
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
} = require('../Controller/admin-controller');
const { authMiddleware, requireAdmin } = require('../Middleware/auth-middleware');

const router = express.Router();

// Protect every /api/admin/* route with JWT + admin role verification
router.use(authMiddleware, requireAdmin);

router.get('/overview', getAdminOverview);
router.get('/revenue', getAdminRevenue);

router.get('/payouts', listPayouts);
router.patch('/payouts/:id', updatePayoutStatus);

router.get('/jobs', listJobs);
router.patch('/jobs/:id', updateJob);

router.get('/provider-requests', listProviderRequests);
router.patch('/provider-requests/:userId', reviewProviderRequest);

router.get('/providers', listApprovedProviders);
router.patch('/providers/:userId/status', updateProviderAccountStatus);

router.get('/users', listUsers);
router.patch('/users/:userId', updateUserStatus);
router.patch('/users/:userId/role', updateUserRole);

router.get('/hazards', listHazards);
router.patch('/hazards/:id/resolve', resolveHazard);
router.delete('/hazards/:id', deleteHazard);

router.post('/broadcast', createBroadcast);

router.get('/settings', getSettings);
router.put('/settings', updateSettings);

router.get('/audit-logs', listAuditLogs);

module.exports = router;
