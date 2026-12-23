export type UserRole = 'USER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export type VenueType =
  | 'FOOTBALL'
  | 'BASKETBALL'
  | 'TENNIS'
  | 'VOLLEYBALL'
  | 'BADMINTON'
  | 'TABLE_TENNIS'
  | 'OTHER';

export interface Venue {
  id: string;
  name: string;
  type: VenueType;
  address: string;
  description: string | null;
  pricePerHour: number;
  imageUrl: string | null;
  amenities: string[];
  isActive: boolean;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface VenueListParams {
  page?: number;
  limit?: number;
  search?: string;
  type?: VenueType | '';
  minPrice?: number;
  maxPrice?: number;
  sort?: 'rating_desc' | 'price_asc' | 'price_desc' | 'name_asc' | 'newest';
  includeInactive?: boolean;
}

export interface CreateVenueRequest {
  name: string;
  type: VenueType;
  address: string;
  description?: string;
  pricePerHour: number;
  imageUrl?: string;
  amenities?: string[];
  isActive?: boolean;
}

export interface UpdateVenueRequest {
  name?: string;
  type?: VenueType;
  address?: string;
  description?: string | null;
  pricePerHour?: number;
  imageUrl?: string | null;
  amenities?: string[];
  isActive?: boolean;
}

export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'BLOCKED';

export interface SlotVenue {
  id: string;
  name: string;
  type: VenueType;
  address: string;
  pricePerHour: number;
  imageUrl: string | null;
}

export interface Slot {
  id: string;
  venueId: string;
  startTime: string;
  endTime: string;
  status: SlotStatus;
  venue: SlotVenue;
  createdAt: string;
  updatedAt: string;
}

export interface SlotListParams {
  page?: number;
  limit?: number;
  venueId?: string;
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: SlotStatus;
  sort?: 'start_asc' | 'start_desc';
}

export interface CreateSlotRequest {
  venueId: string;
  startTime: string;
  endTime: string;
  status?: 'AVAILABLE' | 'BLOCKED';
}

export interface UpdateSlotRequest {
  startTime?: string;
  endTime?: string;
  status?: 'AVAILABLE' | 'BLOCKED';
}

export interface BulkCreateSlotsRequest {
  venueId: string;
  dateFrom: string;
  dateTo: string;
  dailyStart: string;
  dailyEnd: string;
  durationMinutes: number;
}

export interface BulkCreateSlotsResponse {
  created: number;
  skipped: number;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export type PaymentStatus = 'PENDING' | 'PAID' | 'REFUNDED' | 'FAILED';

export interface Booking {
  id: string;
  userId: string;
  slotId: string;
  status: BookingStatus;
  basePrice: number;
  discountPercent: number;
  totalPrice: number;
  paymentStatus: PaymentStatus;
  paymentId: string | null;
  refundAmount: number | null;
  cancellationReason: string | null;
  notes: string | null;
  user: {
    id: string;
    name: string;
    email: string;
  };
  slot: {
    id: string;
    startTime: string;
    endTime: string;
    status: SlotStatus;
    venue: SlotVenue;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BookingListParams {
  page?: number;
  limit?: number;
  status?: BookingStatus | '';
  venueId?: string;
  dateFrom?: string;
  dateTo?: string;
  scope?: 'own' | 'all';
  sort?: 'created_desc' | 'start_asc' | 'start_desc';
}

export interface CreateBookingRequest {
  slotId: string;
  notes?: string;
}

export interface CancelBookingRequest {
  reason?: string;
}

export interface UpdateBookingStatusRequest {
  status: 'COMPLETED' | 'CANCELLED';
  reason?: string;
}

export interface Review {
  id: string;
  userId: string;
  venueId: string;
  rating: number;
  comment: string | null;
  user: {
    id: string;
    name: string;
  };
  venue: {
    id: string;
    name: string;
    type: VenueType;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ReviewStats {
  averageRating: number;
  totalReviews: number;
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}

export interface ReviewListData extends Paginated<Review> {
  stats: ReviewStats;
}

export interface ReviewListParams {
  page?: number;
  limit?: number;
  venueId?: string;
  userId?: string;
  rating?: number;
  sort?: 'newest' | 'oldest' | 'rating_desc' | 'rating_asc';
}

export interface CreateReviewRequest {
  venueId: string;
  rating: number;
  comment?: string;
}

export interface UpdateReviewRequest {
  rating?: number;
  comment?: string | null;
}

export type SubscriptionType = 'MONTHLY' | 'YEARLY';

export interface CreateSubscriptionRequest {
  type: SubscriptionType;
}

export interface Subscription {
  id: string;
  userId: string;
  type: SubscriptionType;
  discount: number;
  price: number;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  type: SubscriptionType;
  discount: number;
  price: number;
  days: number;
}

export interface SubscriptionMyData {
  items: Subscription[];
  active: Subscription | null;
  plans: SubscriptionPlan[];
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}
