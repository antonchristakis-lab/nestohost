import type { Locale } from '@/lib/i18n';

export interface PortalStrings {
  checkingAccess: string;
  portalTitle: string;
  loginTitle: string;
  loginSubtitle: string;
  verifyTitle: string;
  verifySubtitle: (email: string) => string;
  noAccessTitle: string;
  noAccessSubtitle: string;
  emailLabel: string;
  passwordLabel: string;
  signInBtn: string;
  signingIn: string;
  sendVerifyBtn: string;
  sendingVerify: string;
  verifySentToast: string;
  retryRefresh: string;
  logout: string;
  backHome: string;
  inactiveTag: string;
  tabBookings: string;
  tabRequests: string;
  tabRooms: string;
  tabWidget: string;
  tabNotifications: string;
  bookingUpdatedToast: (status: string) => string;
  requestUpdatedToast: (status: string) => string;
  // Shared
  refresh: string;
  loadingDots: string;
  cancel: string;
  save: string;
  saving: string;
  edit: string;
  delete: string;
  all: string;
  actions: string;
  status: string;
  // Bookings tab
  bookingsSearch: string;
  bookingsColCode: string;
  bookingsColGuest: string;
  bookingsColDates: string;
  bookingsColTotal: string;
  bookingsEmpty: string;
  guestsCount: (n: number) => string;
  // Requests tab
  requestsSearch: string;
  requestsColUnitTime: string;
  requestsColCategory: string;
  requestsColMessage: string;
  requestsEmpty: string;
  requestsGeneral: string;
  requestsMarkProgress: string;
  requestsMarkDone: string;
  requestsReopen: string;
  // Rooms tab
  roomsTitle: (hotelName: string) => string;
  roomsSummary: (types: number, total: number) => string;
  roomsAddBtn: string;
  roomsNewTitle: string;
  roomsEditTitle: (name: string) => string;
  roomsFieldName: string;
  roomsFieldMaxGuests: string;
  roomsFieldCount: string;
  roomsFieldPrice: string;
  roomsFieldCurrency: string;
  roomsFieldDesc: string;
  roomsUpdateBtn: string;
  roomsCreateBtn: string;
  roomsEmpty: string;
  roomsColType: string;
  roomsColCapacity: string;
  roomsColCount: string;
  roomsColPrice: string;
  roomsUpTo: (n: number) => string;
  roomsShort: (n: number) => string;
  roomsDeleteConfirm: (name: string) => string;
  roomsSavedToast: (edited: boolean) => string;
  roomsDeletedToast: (name: string) => string;
  // Widget tab
  widgetTitle: (hotelName: string) => string;
  widgetSubtitle: string;
  activeLabel: string;
  inactiveLabel: string;
  widgetInactiveNotice: (path: string) => string;
  widgetPreviewUrl: string;
  copyLink: string;
  copied: string;
  openPreview: string;
  embedTitle: string;
  buttonColor: string;
  saveColorBtn: string;
  colorSavedToast: string;
  colorSaveError: string;
  embedHint: string;
  copyEmbed: string;
  qrTitle: string;
  qrSubtitle: string;
  qrGeneral: string;
  qrUnitLabel: (unit: string) => string;
  qrRoomInputLabel: string;
  qrUrlHeading: string;
  copyUrl: string;
  downloadQr: string;
  preparingPng: string;
  qrHint: string;
  qrDownloadedToast: string;
  qrDownloadError: string;
  copyError: string;
  // Notifications & language tab
  notifTitle: (hotelName: string) => string;
  notifSubtitle: string;
  businessLangLabel: string;
  businessLangHint: string;
  channelLabel: string;
  channelTelegram: string;
  channelTelegramDesc: string;
  channelWhatsapp: string;
  channelWhatsappDesc: string;
  channelBoth: string;
  channelBothDesc: string;
  channelNone: string;
  channelNoneDesc: string;
  telegramSectionTitle: string;
  openBotLink: string;
  telegramChatIdLabel: string;
  telegramHowToTitle: string;
  telegramStep1: string;
  telegramStep2: string;
  telegramStep3: string;
  whatsappSectionTitle: string;
  whatsappPhoneLabel: string;
  whatsappPhoneHint: string;
  sendTestBtn: string;
  sendingTest: string;
  saveSettingsBtn: string;
  settingsSavedToast: string;
  testSuccessTitle: string;
  testPartialTitle: string;
  testFailTitle: string;
  testNetErrorTitle: string;
  testTgOk: string;
  testWaOk: string;
  testTgFail: (reason?: string) => string;
  testWaFail: (reason?: string) => string;
}

import { PORTAL_EL } from '@/lib/portalStrings/el';
import { PORTAL_EN } from '@/lib/portalStrings/en';
import { PORTAL_DE } from '@/lib/portalStrings/de';
import { PORTAL_IT } from '@/lib/portalStrings/it';
import { PORTAL_ES } from '@/lib/portalStrings/es';
import { PORTAL_PT } from '@/lib/portalStrings/pt';
import { PORTAL_FR } from '@/lib/portalStrings/fr';
import { PORTAL_HR } from '@/lib/portalStrings/hr';
import { PORTAL_SR } from '@/lib/portalStrings/sr';

export const PORTAL_STRINGS: Record<Locale, PortalStrings> = {
  el: PORTAL_EL,
  en: PORTAL_EN,
  de: PORTAL_DE,
  it: PORTAL_IT,
  es: PORTAL_ES,
  pt: PORTAL_PT,
  fr: PORTAL_FR,
  hr: PORTAL_HR,
  sr: PORTAL_SR,
};
