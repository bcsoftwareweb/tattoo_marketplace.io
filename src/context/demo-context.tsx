"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEMO_ACCOUNTS, accountBlock, accountForRole, authenticate } from "@/lib/auth";
import type { BookingAction } from "@/lib/booking";
import {
  addPortfolio,
  addPostComment,
  addService,
  applyBookingAction,
  createBookingRequest,
  deleteCategory,
  deletePortfolio,
  deleteService,
  createSocialPost,
  removeSocialPost,
  sendDepositLink,
  deleteStyle,
  ensureConversation,
  markAllRead,
  markNotificationRead,
  saveCategory,
  saveStyle,
  sendMessage,
  submitArtistApplication,
  submitStudioApplication,
  setCustomerStatus,
  setReportStatus,
  setReviewStatus,
  submitArtistReport,
  submitArtistReview,
  suspendReportedArtist,
  setVerification,
  submitDesignOwnershipRequest,
  reviewDesignOwnershipRequest,
  toggleAvailability,
  toggleFavorite,
  togglePostLike,
  toggleFeatured,
  updateArtistProfile,
  updateCancellationPolicy,
  updateCustomer,
  updatePortfolio,
  updateService,
  updateSettings,
  addCalendarHold,
  removeCalendarHold,
  updateArtistSchedule,
  updateWorkingHours,
  updateArtistShops,
  updateShopProfile,
  sendHireRequest,
  respondToHireRequest,
  type ArtistApplication,
  type ArtistPatch,
  type BookingDraft,
  type ReviewDraft,
  type DesignOwnershipDraft,
  type SocialPostDraft,
  type HireDraft,
  type StudioApplication,
} from "@/lib/mutations";
import { createSeed, upgradeState } from "@/lib/seed";
import { clearCommunityVideos, deleteCommunityVideo } from "@/lib/community-video";
import { loadLocalAccounts, loadSession, loadState, saveLocalAccounts, saveSession, saveState } from "@/lib/storage";
import type { Actor, CancellationPolicy, Category, Customer, DemoState, PlatformSettings, PortfolioItem, Role, Service, Session, TattooShop, TattooStyle } from "@/lib/types";
import { uid } from "@/lib/format";

interface Toast {
  id: string;
  text: string;
}

interface DemoContextValue {
  state: DemoState;
  session: Session | null;
  ready: boolean;
  toasts: Toast[];
  login: (email: string, password: string) => { ok: true; session: Session } | { ok: false; error: string };
  register: (name: string, email: string, password: string) => { ok: true; session: Session } | { ok: false; error: string };
  logout: () => void;
  switchTo: (role: Role) => { ok: true; session: Session } | { ok: false; error: string };
  resetDemo: () => void;
  toast: (text: string) => void;
  dismissToast: (id: string) => void;
  updateArtist: (patch: ArtistPatch) => string | null;
  saveCancellation: (policy: CancellationPolicy) => string | null;
  addPortfolioItem: (input: Omit<PortfolioItem, "id" | "artistId" | "createdAt">) => string | null;
  editPortfolio: (id: string, patch: Partial<PortfolioItem>) => string | null;
  removePortfolio: (id: string) => string | null;
  submitDesignOwnershipClaim: (portfolioItemId: string, draft: DesignOwnershipDraft) => string | null;
  reviewDesignOwnershipClaim: (requestId: string, status: "approved" | "rejected", note: string) => string | null;
  addArtistService: (input: Omit<Service, "id" | "artistId">) => string | null;
  editService: (id: string, patch: Partial<Service>) => string | null;
  removeService: (id: string) => string | null;
  toggleDay: (date: string) => string | null;
  saveHours: (hours: DemoState["artists"][number]["workingHours"]) => string | null;
  saveSchedule: (schedule: DemoState["artists"][number]["schedule"]) => string | null;
  addHold: (hold: { date: string; start: string; end: string }) => string | null;
  removeHold: (holdId: string) => string | null;
  saveCustomer: (patch: Partial<Pick<Customer, "name" | "phone" | "photo" | "borough" | "neighborhood" | "bio" | "socials">>) => string | null;
  favorite: (artistId: string) => string | null;
  openThread: (artistId: string) => { id?: string; error?: string };
  postMessage: (conversationId: string, body: string, attachment: { name: string; url: string } | null) => string | null;
  requestAppointment: (draft: BookingDraft) => { id?: string; error?: string };
  act: (bookingId: string, action: BookingAction) => string | null;
  readNotification: (id: string) => void;
  readAll: () => void;
  verifyArtist: (artistId: string, status: DemoState["artists"][number]["verificationStatus"], note: string) => string | null;
  setCustomerAccess: (customerId: string, status: Customer["status"]) => string | null;
  moderateReview: (reviewId: string, status: DemoState["reviews"][number]["status"]) => string | null;
  submitReview: (draft: ReviewDraft) => string | null;
  reportArtist: (artistId: string, reason: string) => string | null;
  suspendReportedArtist: (reportId: string) => string | null;
  resolveReport: (reportId: string, status: DemoState["reports"][number]["status"]) => string | null;
  featureArtist: (artistId: string) => string | null;
  editStyle: (input: TattooStyle) => string | null;
  removeStyle: (id: string) => string | null;
  editCategory: (input: Category) => string | null;
  removeCategory: (id: string) => string | null;
  savePlatform: (patch: Partial<PlatformSettings>) => string | null;
  submitApplication: (input: ArtistApplication) => { id?: string; error?: string };
  submitStudioApplication: (input: StudioApplication) => { id?: string; error?: string };
  publishPost: (draft: SocialPostDraft) => { id?: string; error?: string };
  removePost: (postId: string) => string | null;
  likePost: (postId: string) => string | null;
  commentOnPost: (postId: string, body: string) => string | null;
  sendBookingDepositLink: (conversationId: string, bookingId: string) => string | null;
  updateArtistShopAssociations: (shopIds: string[]) => string | null;
  saveShop: (patch: Partial<Pick<TattooShop, "name" | "phone" | "photo" | "bio" | "borough" | "neighborhood" | "address" | "website">>) => string | null;
  hireArtist: (draft: HireDraft) => { id?: string; error?: string };
  respondToHire: (requestId: string, response: "accepted" | "declined") => string | null;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DemoState>(() => createSeed());
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const stored = loadState();
    if (stored) setState(upgradeState(stored));
    setSession(loadSession());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const error = saveState(state);
    if (error) {
      setToasts((current) => [...current, { id: uid("toast"), text: error }]);
    }
  }, [state, ready]);

  useEffect(() => {
    if (!ready) return;
    saveSession(session);
  }, [session, ready]);

  useEffect(() => {
    if (!ready || !session) return;
    const block = accountBlock(state, session);
    if (!block) return;
    setSession(null);
    setToasts((current) => [...current, { id: uid("toast"), text: block }]);
  }, [ready, session, state]);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const api = useMemo<DemoContextValue>(() => {
    const toast = (text: string) => setToasts((current) => [...current, { id: uid("toast"), text }]);
    const actor = (): Actor | null => (session ? { role: session.role, userId: session.userId } : null);
    const now = () => new Date().toISOString();
    const commit = (result: { state: DemoState; error?: string; id?: string }, success?: string) => {
      if (result.error) {
        toast(result.error);
        return result.error;
      }
      setState(result.state);
      if (success) toast(success);
      return null;
    };

    return {
      state,
      session,
      ready,
      toasts,
      toast,
      dismissToast,
      login: (email, password) => {
        const result = authenticate(email, password);
        if (result.ok) {
          const block = accountBlock(state, result.session);
          if (block) return { ok: false, error: block };
          setSession(result.session);
          return result;
        }
        const local = loadLocalAccounts().find((account) => account.email === email.trim().toLowerCase());
        if (!local || local.password !== password) return result;
        const session = { role: "customer" as const, userId: local.userId, email: local.email, name: local.name };
        const block = accountBlock(state, session);
        if (block) return { ok: false, error: block };
        setSession(session);
        return { ok: true, session };
      },
      register: (name, email, password) => {
        const trimmed = name.trim();
        const normalized = email.trim().toLowerCase();
        if (!trimmed) return { ok: false, error: "Enter your name." };
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return { ok: false, error: "Enter a valid email address." };
        if (password.length < 8) return { ok: false, error: "Use at least 8 characters." };
        if (DEMO_ACCOUNTS.some((account) => account.email === normalized) || state.customers.some((customer) => customer.email.toLowerCase() === normalized)) {
          return { ok: false, error: "An account already uses that email." };
        }
        const customer: Customer = {
          id: uid("customer"),
          name: trimmed,
          email: normalized,
          phone: "",
          borough: "",
          neighborhood: "",
          photo: "",
          bio: "",
          socials: { instagram: "", tiktok: "", facebook: "", linkedin: "", x: "", youtube: "" },
          status: "active",
          joinedAt: new Date().toISOString().slice(0, 10),
        };
        setState({ ...state, customers: [...state.customers, customer] });
        saveLocalAccounts([...loadLocalAccounts(), { email: normalized, password, userId: customer.id, name: trimmed }]);
        const session = { role: "customer" as const, userId: customer.id, email: normalized, name: trimmed };
        setSession(session);
        return { ok: true, session };
      },
      logout: () => setSession(null),
      switchTo: (role) => {
        const account = accountForRole(role);
        if (!account) return { ok: false, error: "That demo account is missing." };
        const next = { role: account.role, userId: account.userId, email: account.email, name: account.name };
        const block = accountBlock(state, next);
        if (block) return { ok: false, error: block };
        setSession(next);
        return { ok: true, session: next };
      },
      resetDemo: () => {
        const fresh = createSeed();
        setState(fresh);
        saveLocalAccounts([]);
        toast("Demo data reset to the original sample.");
        void clearCommunityVideos().catch((reason: unknown) => {
          toast(reason instanceof Error ? `Demo videos could not be cleared: ${reason.message}` : "Demo videos could not be cleared.");
        });
      },
      updateArtist: (patch) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateArtistProfile(state, who.userId, patch, who), "Profile saved.");
      },
      saveCancellation: (policy) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateCancellationPolicy(state, who.userId, policy, who), "Cancellation rules saved.");
      },
      addPortfolioItem: (input) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(addPortfolio(state, who.userId, input, who, now()), input.kind === "flash" ? "Flash design added." : "Portfolio piece added.");
      },
      editPortfolio: (id, patch) => {
        const who = actor();
        if (!who) return "Sign in again.";
        const message = patch.available === false ? "Flash marked sold out." : patch.available === true ? "Flash is available again." : "Portfolio updated.";
        return commit(updatePortfolio(state, id, patch, who), message);
      },
      removePortfolio: (id) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(deletePortfolio(state, id, who), "Portfolio piece removed.");
      },
      submitDesignOwnershipClaim: (portfolioItemId, draft) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(submitDesignOwnershipRequest(state, portfolioItemId, draft, who, now()), "Ownership claim sent for admin review.");
      },
      reviewDesignOwnershipClaim: (requestId, status, note) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(reviewDesignOwnershipRequest(state, requestId, status, note, who, now()), status === "approved" ? "Design ownership verified." : "Ownership claim rejected.");
      },
      addArtistService: (input) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(addService(state, who.userId, input, who), "Service added.");
      },
      editService: (id, patch) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateService(state, id, patch, who), "Service updated.");
      },
      removeService: (id) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(deleteService(state, id, who), "Service removed.");
      },
      toggleDay: (date) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(toggleAvailability(state, who.userId, date, who));
      },
      saveHours: (hours) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateWorkingHours(state, who.userId, hours, who), "Working hours saved.");
      },
      saveSchedule: (schedule) => {
        const who = actor();
        if (!who || !schedule) return "Sign in again.";
        return commit(updateArtistSchedule(state, who.userId, schedule, who), "Appointment rules saved.");
      },
      addHold: (hold) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(addCalendarHold(state, who.userId, hold, who), "That time is now held.");
      },
      removeHold: (holdId) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(removeCalendarHold(state, who.userId, holdId, who), "Held time removed.");
      },
      saveCustomer: (patch) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateCustomer(state, who.userId, patch, who), "Profile saved.");
      },
      updateArtistShopAssociations: (shopIds) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateArtistShops(state, who.userId, shopIds, who), "Shop associations saved.");
      },
      saveShop: (patch) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateShopProfile(state, who.userId, patch, who), "Shop profile saved.");
      },
      hireArtist: (draft) => {
        const who = actor();
        if (!who) return { error: "Sign in as a shop to hire artists." };
        const result = sendHireRequest(state, draft, who, now());
        if (result.error) return { error: result.error };
        setState(result.state);
        toast("Hire request sent.");
        return { id: result.id };
      },
      respondToHire: (requestId, response) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(respondToHireRequest(state, requestId, response, who, now()), response === "accepted" ? "Hire request accepted." : "Hire request declined.");
      },
      favorite: (artistId) => {
        const who = actor();
        if (!who) return "Sign in as a customer to save artists.";
        return commit(toggleFavorite(state, who.userId, artistId, who));
      },
      openThread: (artistId) => {
        const who = actor();
        if (!who || who.role !== "customer") return { error: "Sign in as a customer to message artists." };
        const opened = ensureConversation(state, who.userId, artistId);
        setState(opened.state);
        return { id: opened.conversationId };
      },
      postMessage: (conversationId, body, attachment) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(sendMessage(state, conversationId, body, attachment, who, now()));
      },
      sendBookingDepositLink: (conversationId, bookingId) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(sendDepositLink(state, conversationId, bookingId, who, now()), "Deposit link sent.");
      },
      requestAppointment: (draft) => {
        const who = actor();
        if (!who) return { error: "Sign in as a customer to request an appointment." };
        const result = createBookingRequest(state, draft, who, now());
        if (result.error) return { error: result.error };
        setState(result.state);
        toast("Request sent.");
        return { id: result.id };
      },
      act: (bookingId, action) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(applyBookingAction(state, bookingId, action, who, now()));
      },
      readNotification: (id) => {
        const who = actor();
        if (!who) return;
        setState(markNotificationRead(state, id, who).state);
      },
      readAll: () => {
        const who = actor();
        if (!who) return;
        setState(markAllRead(state, who).state);
      },
      verifyArtist: (artistId, status, note) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(setVerification(state, artistId, status, note, who, now()), "Verification updated.");
      },
      setCustomerAccess: (customerId, status) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(setCustomerStatus(state, customerId, status, who, now()), status === "suspended" ? "Customer suspended." : "Customer reactivated.");
      },
      moderateReview: (reviewId, status) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(setReviewStatus(state, reviewId, status, who), "Review updated.");
      },
      submitReview: (draft) => {
        const who = actor();
        if (!who) return "Sign in as a customer to review an artist.";
        return commit(submitArtistReview(state, draft, who, now()), "Review saved.");
      },
      reportArtist: (artistId, reason) => {
        const who = actor();
        if (!who) return "Sign in as a customer to report an artist.";
        return commit(submitArtistReport(state, artistId, reason, who, now()), "Report sent to an administrator.");
      },
      resolveReport: (reportId, status) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(setReportStatus(state, reportId, status, who, now()), status === "dismissed" ? "Report dismissed." : "Report marked reviewed.");
      },
      suspendReportedArtist: (reportId) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(suspendReportedArtist(state, reportId, who, now()), "Artist suspended and report closed.");
      },
      featureArtist: (artistId) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(toggleFeatured(state, artistId, who));
      },
      editStyle: (input) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(saveStyle(state, input, who), "Style saved.");
      },
      removeStyle: (id) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(deleteStyle(state, id, who), "Style removed.");
      },
      editCategory: (input) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(saveCategory(state, input, who), "Category saved.");
      },
      removeCategory: (id) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(deleteCategory(state, id, who), "Category removed.");
      },
      savePlatform: (patch) => {
        const who = actor();
        if (!who) return "Sign in again.";
        return commit(updateSettings(state, patch, who), "Settings saved.");
      },
      submitApplication: (input) => {
        const result = submitArtistApplication(state, input, now());
        if (result.error) return { error: result.error };
        setState(result.state);
        return { id: result.id };
      },
      submitStudioApplication: (input) => {
        const result = submitStudioApplication(state, input, now());
        if (result.error) return { error: result.error };
        setState(result.state);
        return { id: result.id };
      },
      publishPost: (draft) => {
        const who = actor();
        if (!who) return { error: "Sign in as a customer to publish a post." };
        const result = createSocialPost(state, draft, who, now());
        if (result.error) return { error: result.error };
        setState(result.state);
        toast("Post published.");
        return { id: result.id };
      },
      removePost: (postId) => {
        const who = actor();
        if (!who) return "Sign in again.";
        const post = state.posts.find((item) => item.id === postId);
        const error = commit(removeSocialPost(state, postId, who), "Post removed.");
        if (!error && post?.videoId) {
          void deleteCommunityVideo(post.videoId).catch((reason: unknown) => {
            toast(reason instanceof Error ? `The post was removed, but its Flash could not be deleted: ${reason.message}` : "The post was removed, but its Flash could not be deleted.");
          });
        }
        return error;
      },
      likePost: (postId) => {
        const who = actor();
        if (!who) return "Sign in with an account to like posts.";
        return commit(togglePostLike(state, postId, who));
      },
      commentOnPost: (postId, body) => {
        const who = actor();
        if (!who) return "Sign in with an account to comment.";
        return commit(addPostComment(state, postId, body, who, now()), "Comment added.");
      },
    };
  }, [dismissToast, ready, session, state, toasts]);

  return (
    <DemoContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4">
        {toasts.map((item) => (
          <ToastNotice key={item.id} id={item.id} text={item.text} onDismiss={dismissToast} />
        ))}
      </div>
    </DemoContext.Provider>
  );
}

const TOAST_HOLD_MS = 1500;
const TOAST_FADE_MS = 400;

function ToastNotice({ id, text, onDismiss }: { id: string; text: string; onDismiss: (id: string) => void }) {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const enter = window.setTimeout(() => setShown(true), 30);
    return () => window.clearTimeout(enter);
  }, []);

  useEffect(() => {
    if (leaving) return;
    const timer = window.setTimeout(() => setLeaving(true), TOAST_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => onDismiss(id), TOAST_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [id, leaving, onDismiss]);

  const visible = shown && !leaving;
  return (
    <button
      type="button"
      className="max-w-md bg-ink px-4 py-3 text-left text-sm text-white"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(8px)",
        transition: `opacity ${TOAST_FADE_MS}ms ease-in-out, transform ${TOAST_FADE_MS}ms ease-in-out`,
        pointerEvents: visible ? "auto" : "none",
      }}
      onClick={() => setLeaving(true)}
    >
      {text}
    </button>
  );
}

export function useDemo() {
  const value = useContext(DemoContext);
  if (!value) throw new Error("useDemo must be used within DemoProvider");
  return value;
}
