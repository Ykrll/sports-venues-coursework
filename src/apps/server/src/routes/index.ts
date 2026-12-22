import { Router } from 'express';
import authRoutes from './auth.routes';
import venueRoutes from './venue.routes';
import slotRoutes from './slot.routes';
import bookingRoutes from './booking.routes';
import reviewRoutes from './review.routes';
import subscriptionRoutes from './subscription.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/venues', venueRoutes);
router.use('/slots', slotRoutes);
router.use('/bookings', bookingRoutes);
router.use('/reviews', reviewRoutes);
router.use('/subscriptions', subscriptionRoutes);

export default router;
