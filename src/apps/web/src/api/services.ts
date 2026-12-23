import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type {
  AuthResponse,
  Booking,
  BookingListParams,
  BulkCreateSlotsRequest,
  BulkCreateSlotsResponse,
  CancelBookingRequest,
  CreateBookingRequest,
  CreateReviewRequest,
  CreateSlotRequest,
  CreateSubscriptionRequest,
  CreateVenueRequest,
  Paginated,
  Review,
  ReviewListData,
  ReviewListParams,
  ReviewStats,
  Slot,
  SlotListParams,
  Subscription,
  SubscriptionMyData,
  UpdateBookingStatusRequest,
  UpdateReviewRequest,
  UpdateSlotRequest,
  UpdateVenueRequest,
  User,
  Venue,
  VenueListParams,
} from '../types/api.types';

function compactParams(params: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
}

export const authApi = {
  register: (data: { email: string; password: string; name: string; phone?: string }) =>
    apiPost<AuthResponse>('/auth/register', data),
  login: (data: { email: string; password: string }) => apiPost<AuthResponse>('/auth/login', data),
  me: () => apiGet<User>('/auth/me'),
  updateProfile: (data: { name?: string; phone?: string | null }) => apiPatch<User>('/auth/me', data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    apiPatch<{ message: string }>('/auth/password', data),
};

export const venuesApi = {
  list: (params: VenueListParams = {}) =>
    apiGet<Paginated<Venue>>('/venues', compactParams({ ...params })),
  getById: (id: string, params: { includeInactive?: boolean } = {}) =>
    apiGet<Venue>(`/venues/${id}`, compactParams({ ...params })),
  create: (data: CreateVenueRequest) => apiPost<Venue>('/venues', data),
  update: (id: string, data: UpdateVenueRequest) => apiPatch<Venue>(`/venues/${id}`, data),
  remove: (id: string) => apiDelete<{ message: string }>(`/venues/${id}`),
};

export const slotsApi = {
  list: (params: SlotListParams = {}) =>
    apiGet<Paginated<Slot>>('/slots', compactParams({ ...params })),
  create: (data: CreateSlotRequest) => apiPost<Slot>('/slots', data),
  bulkCreate: (data: BulkCreateSlotsRequest) =>
    apiPost<BulkCreateSlotsResponse>('/slots/bulk', data),
  update: (id: string, data: UpdateSlotRequest) => apiPatch<Slot>(`/slots/${id}`, data),
  remove: (id: string) => apiDelete<{ message: string }>(`/slots/${id}`),
};

export const bookingsApi = {
  list: (params: BookingListParams = {}) =>
    apiGet<Paginated<Booking>>('/bookings', compactParams({ ...params })),
  getById: (id: string) => apiGet<Booking>(`/bookings/${id}`),
  create: (data: CreateBookingRequest) => apiPost<Booking>('/bookings', data),
  pay: (id: string) => apiPost<Booking>(`/bookings/${id}/pay`),
  cancel: (id: string, data: CancelBookingRequest = {}) =>
    apiPost<Booking>(`/bookings/${id}/cancel`, data),
  updateStatus: (id: string, data: UpdateBookingStatusRequest) =>
    apiPatch<Booking>(`/bookings/${id}/status`, data),
};

export const reviewsApi = {
  list: (params: ReviewListParams = {}) =>
    apiGet<ReviewListData>('/reviews', compactParams({ ...params })),
  stats: (venueId?: string) =>
    apiGet<ReviewStats>('/reviews/stats', compactParams({ venueId })),
  create: (data: CreateReviewRequest) => apiPost<Review>('/reviews', data),
  update: (id: string, data: UpdateReviewRequest) => apiPatch<Review>(`/reviews/${id}`, data),
  remove: (id: string) => apiDelete<{ message: string }>(`/reviews/${id}`),
};

export const subscriptionsApi = {
  my: () => apiGet<SubscriptionMyData>('/subscriptions/my'),
  create: (data: CreateSubscriptionRequest) => apiPost<Subscription>('/subscriptions', data),
  listAll: (params: { page?: number; limit?: number } = {}) =>
    apiGet<Paginated<Subscription>>('/subscriptions', compactParams({ ...params })),
};
