import { Toaster } from "@/components/ui/toaster"
import ReminderAlarm from "@/components/showpilot/ReminderAlarm"
import OfflineBanner from "@/components/showpilot/OfflineBanner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { SITE } from '@/lib/siteUrl';
import { useEffect } from 'react';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import EmailChange from '@/pages/EmailChange';
import Home from '@/pages/Home';
import HomeRouter from '@/pages/HomeRouter';
import EventbriteCallback from '@/pages/EventbriteCallback';
import EventSky from '@/pages/EventSky';
import BandCalendar from '@/pages/BandCalendar';
import ShowDetail from '@/pages/ShowDetail';
import CalendarPage from '@/pages/CalendarPage';
import Experience from '@/pages/Experience';
import TechChats from '@/pages/TechChats';
import SharedShow from '@/pages/SharedShow';
import TourManagerIntake from '@/pages/TourManagerIntake';
import IntakeShortLink from '@/pages/IntakeShortLink';
import EventLink from '@/pages/EventLink';
import PackagePreviewFrame from "@/pages/PreviewFrame";
import BookingPackage from '@/pages/BookingPackage';
import PackageView from '@/pages/PackageView';
import VenueOffer from '@/pages/VenueOffer';
import BookAct from '@/pages/BookAct';
import GuestBookingStatus from '@/pages/GuestBookingStatus';
import VenuePackageView from '@/pages/VenuePackageView';
import DayPackage from '@/pages/DayPackage';
import TechAskView from '@/pages/TechAskView';
import Bookings from '@/pages/Bookings';
import PilotCardView from '@/pages/PilotCardView';
import PilotWorkHistory from '@/pages/PilotWorkHistory';
import ArchivedShows from '@/pages/ArchivedShows';
import OpenerIntake from '@/pages/OpenerIntake';
import ManagerLinksPage from '@/pages/ManagerLinksPage';
import MyTemplates from '@/pages/MyTemplates';
import Roster from '@/pages/Roster';
import RigStage from '@/pages/RigStage';
import OpenEvent from '@/pages/OpenEvent';
import VenueRecords from '@/pages/VenueRecords';
import AchievementsPage from '@/pages/AchievementsPage';
import NewEventForNonTech from '@/pages/NewEventForNonTech';
import Logbook from '@/pages/Logbook';
import PublicLogbook from '@/pages/PublicLogbook';
import SharedGig from '@/pages/SharedGig';
import PlotLink from '@/pages/PlotLink';
import GigWeb from '@/pages/GigWeb';
import FanEvent from '@/pages/FanEvent';
import FanUnsubscribe from '@/pages/FanUnsubscribe';
import VenueProfile from '@/pages/VenueProfile';
import RoleFullProfile from '@/pages/RoleFullProfile';
import GigRooms from '@/pages/GigRooms';
import EventTasks from '@/pages/EventTasks';
import GigDirectMessages from '@/pages/GigDirectMessages';
import LinkedGigs from '@/pages/LinkedGigs';
import About from '@/pages/About';
import Privacy from '@/pages/Privacy';
import MePage from "@/pages/MePage";
import Admin from '@/pages/Admin';
import Focus from '@/pages/Focus';
import Reports from '@/pages/Reports';
import ShortLink from '@/pages/ShortLink';
import DjTools from '@/pages/DjTools';
import DjGigs from '@/pages/DjGigs';
import DjProfile from '@/pages/DjProfile';
import DjPressKit from '@/pages/DjPressKit';
import DjRequestChat from '@/pages/DjRequestChat';
import DjEvent from '@/pages/DjEvent';
import DjShortLink from '@/pages/DjShortLink';
import DjSetUpload from '@/pages/DjSetUpload';
import DjDriveCallback from '@/pages/DjDriveCallback';
import { NavTracker } from '@/lib/navHistory';
import AlertBanner from '@/components/showpilot/AlertBanner';
import { FAN_RSVP_OPEN, DIRECT_MESSAGES_OPEN } from '@/lib/hiddenProfiles';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0d0d0d]">
        <div className="w-8 h-8 border-4 border-[#8CFF3D]/20 border-t-[#8CFF3D] rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/email-change" element={<EmailChange />} />
      <Route path="/shared/:id" element={<SharedShow />} />
      {/* A stage plot shared with an LD by link (job 440). */}
      <Route path="/plot/:token" element={<PlotLink />} />
      <Route path="/tm-intake" element={<TourManagerIntake />} />
      <Route path="/intake/:code" element={<IntakeShortLink />} />
      <Route path="/v/:code" element={<EventLink />} />
      <Route path="/preview-frame/package" element={<PackagePreviewFrame />} />
      {/* Booking package (job 246): the artist / manager builds and sends it. */}
      <Route path="/book" element={<BookingPackage />} />
      <Route path="/book/:id" element={<BookingPackage />} />
      <Route path="/book-act" element={<BookAct />} />
      {/* A guest's booking request, from an act's card (job 552). */}
      <Route path="/gb/:key" element={<GuestBookingStatus />} />
      <Route path="/offer" element={<VenueOffer />} />
      <Route path="/offer/:id" element={<VenueOffer />} />
      {/* The venue opens a package; a tech opens an "are you free?" ask. */}
      <Route path="/p/:code" element={<PackageView />} />
      <Route path="/t/:code" element={<TechAskView />} />
      {/* A venue's template sent as a package (job 298). */}
      <Route path="/vp/:code" element={<VenuePackageView />} />
      {/* Day-of package (job 320): a web of the event's sheets, by link. */}
      <Route path="/dp/:code" element={<DayPackage />} />
      <Route path="/opener-intake" element={<OpenerIntake />} />
      <Route path="/logbook/public" element={<PublicLogbook />} />
      <Route path="/gig/shared" element={<SharedGig />} />
      <Route path="/gig/web" element={<GigWeb />} />
      {/* Public fan pages: off while the fan side is switched off (lib/hiddenProfiles.js). */}
      {FAN_RSVP_OPEN && <Route path="/rsvp/:token" element={<FanEvent />} />}
      {FAN_RSVP_OPEN && <Route path="/rsvp/:token/sky" element={<EventSky />} />}
      {/* Older links and QR codes that are already out there */}
      {FAN_RSVP_OPEN && <Route path="/e/:token" element={<FanEvent />} />}
      {FAN_RSVP_OPEN && <Route path="/e/:token/sky" element={<EventSky />} />}
      <Route path="/fan/unsubscribe" element={<FanUnsubscribe />} />
      <Route path="/gig/venue" element={<VenueProfile />} />
      <Route path="/gig/role" element={<RoleFullProfile />} />
      <Route path="/gig/rooms" element={<GigRooms />} />
      <Route path="/gig/tasks" element={<EventTasks />} />
      <Route path="/gig/messages" element={DIRECT_MESSAGES_OPEN ? <GigDirectMessages /> : <MessagesToRooms />} />
      <Route path="/linked" element={<LinkedGigs />} />
      <Route path="/about" element={<About />} />
      <Route path="/privacy" element={<Privacy />} />
      {/* A DJ's press kit at its share link (job 457): public, no sign-in. */}
      <Route path="/kit/:token" element={<DjPressKit />} />
      {/* A promoter's chat with a DJ about a date (job 466): public, private link. */}
      <Route path="/r/:token" element={<DjRequestChat />} />
      <Route path="/dj/set/:token" element={<DjSetUpload />} />
      <Route path="/s/:code" element={<DjShortLink />} />
      <Route path="/l/:code" element={<ShortLink />} />
      <Route path="/pilot/:token" element={<PilotCardView />} />
      <Route path="/pilot/:token/history" element={<PilotWorkHistory />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/" element={<HomeRouter />} />
        <Route path="/band/calendar" element={<BandCalendar />} />
        <Route path="/show/:id" element={<ShowDetail />} />
        <Route path="/calendar" element={<CalendarPage />} />
        {/* A calendar entry's link (job 411). */}
        <Route path="/open/:id" element={<OpenEvent />} />
        <Route path="/experience" element={<Experience />} />
        <Route path="/chats" element={<TechChats />} />
        <Route path="/archived" element={<ArchivedShows />} />
        <Route path="/manager-links" element={<ManagerLinksPage />} />
        {/* Old single-template page; templates for every profile live in My Templates now. */}
        <Route path="/band-profile" element={<Navigate to="/my-templates" replace />} />
        <Route path="/my-templates" element={<MyTemplates />} />
        <Route path="/roster" element={<Roster />} />
        {/* The LD's 3D stages (job 383). */}
        <Route path="/rig" element={<RigStage />} />
        <Route path="/records" element={<VenueRecords />} />
        <Route path="/achievements" element={<AchievementsPage />} />
        <Route path="/bookings" element={<Bookings />} />
        <Route path="/event/new" element={<NewEventForNonTech />} />
        <Route path="/logbook" element={<Logbook />} />
        <Route path="/eventbrite/callback" element={<EventbriteCallback />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/focus" element={<Focus />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/dj" element={<DjTools />} />
        <Route path="/dj/gigs" element={<DjGigs />} />
        <Route path="/dj/profile" element={<DjProfile />} />
        <Route path="/dj/event" element={<DjEvent />} />
        <Route path="/dj/drive/callback" element={<DjDriveCallback />} />
      </Route>
      {/* Custom fan links: showpilot.space/<name>. Every real page above wins; this only
          catches a single unknown word, and FanEvent shows "not available" if it isn't one. */}
      {FAN_RSVP_OPEN && <Route path="/:token" element={<FanEvent />} />}
      {FAN_RSVP_OPEN && <Route path="/:token/sky" element={<EventSky />} />}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

// The address search engines should list for this page: always
// showpilot.space, never a vercel.app address (job 523).
function CanonicalLink() {
  const { pathname } = useLocation();
  useEffect(() => {
    const el = document.querySelector('link[rel="canonical"]');
    if (el) el.setAttribute("href", SITE + pathname);
  }, [pathname]);
  return null;
}

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <CanonicalLink />
          <ScrollToTop />
          <NavTracker />
          <AuthenticatedApp />
          <AlertBanner />
        </Router>
        <Toaster />
        <OfflineBanner />
        <ReminderAlarm />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App

// Private messages are switched off (lib/hiddenProfiles.js): old links land
// on the same event's rooms instead.
function MessagesToRooms() {
  const token = new URLSearchParams(window.location.search).get("token");
  return <Navigate to={token ? `/gig/rooms?token=${token}` : "/"} replace />;
}
