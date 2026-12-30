export interface HotelRoomTypeDTO {
  id: string;
  name: string;
  description: string;
  maxGuests: number;
  totalRooms: number;
  basePricePerNight: number;
  currency: string;
}

export interface HotelDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  checkinTime: string;
  checkoutTime: string;
  amenities: string[];
  cancellationPolicy: string;
  bookingUrl: string | null;
  isActive: boolean;
  totalRooms: number;
  minPricePerNight: number | null;
  currency: string;
  roomTypes: HotelRoomTypeDTO[];
}
