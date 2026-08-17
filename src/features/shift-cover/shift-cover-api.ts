import { supabase } from "../../lib/supabase";
import type {
  ShiftCoverAssignmentOption,
  ShiftCoverCandidate,
  ShiftCoverRequest,
} from "./types";

export async function listMyShiftCoverAssignments(): Promise<
  ShiftCoverAssignmentOption[]
> {
  const { data, error } = await supabase.rpc("list_my_shift_cover_assignments");

  if (error) {
    throw new Error(`Không thể tải danh sách ca có thể nhờ thay: ${error.message}`);
  }

  return (data ?? []) as ShiftCoverAssignmentOption[];
}

export async function listShiftCoverCandidates(
  assignmentId: string,
): Promise<ShiftCoverCandidate[]> {
  const { data, error } = await supabase.rpc("list_shift_cover_candidates", {
    p_assignment_id: assignmentId,
  });

  if (error) {
    throw new Error(`Không thể tải danh sách đồng nghiệp: ${error.message}`);
  }

  return (data ?? []) as ShiftCoverCandidate[];
}

export async function createShiftCoverRequest(
  assignmentId: string,
  requestedUserId: string,
  requesterNote: string,
): Promise<string> {
  const { data, error } = await supabase.rpc("create_shift_cover_request_safe", {
    p_assignment_id: assignmentId,
    p_requested_user_id: requestedUserId,
    p_requester_note: requesterNote.trim() || null,
  });

  if (error) {
    throw new Error(`Không thể gửi yêu cầu thay ca: ${error.message}`);
  }

  return data as string;
}

export async function listMyShiftCoverRequests(): Promise<ShiftCoverRequest[]> {
  const { data, error } = await supabase.rpc("list_my_shift_cover_requests");

  if (error) {
    throw new Error(`Không thể tải yêu cầu thay ca của bạn: ${error.message}`);
  }

  return (data ?? []) as ShiftCoverRequest[];
}

export async function cancelShiftCoverRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_shift_cover_request_safe", {
    p_request_id: requestId,
  });

  if (error) {
    throw new Error(`Không thể hủy yêu cầu thay ca: ${error.message}`);
  }
}

export async function listAdminShiftCoverRequests(): Promise<ShiftCoverRequest[]> {
  const { data, error } = await supabase.rpc("list_admin_shift_cover_requests");

  if (error) {
    throw new Error(`Không thể tải yêu cầu thay ca: ${error.message}`);
  }

  return (data ?? []) as ShiftCoverRequest[];
}

export async function getPendingShiftCoverRequestCount(): Promise<number> {
  const { data, error } = await supabase.rpc("get_pending_shift_cover_request_count");

  if (error) {
    throw new Error(`Không thể tải số yêu cầu thay ca: ${error.message}`);
  }

  return Number(data ?? 0);
}

export async function approveShiftCoverRequest(
  requestId: string,
  adminNote: string,
): Promise<void> {
  const { error } = await supabase.rpc("approve_shift_cover_request_safe", {
    p_request_id: requestId,
    p_admin_note: adminNote.trim() || null,
  });

  if (error) {
    throw new Error(`Không thể duyệt yêu cầu thay ca: ${error.message}`);
  }
}

export async function rejectShiftCoverRequest(
  requestId: string,
  adminNote: string,
): Promise<void> {
  const { error } = await supabase.rpc("reject_shift_cover_request_safe", {
    p_request_id: requestId,
    p_admin_note: adminNote.trim() || null,
  });

  if (error) {
    throw new Error(`Không thể từ chối yêu cầu thay ca: ${error.message}`);
  }
}
