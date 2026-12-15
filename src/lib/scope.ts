import mongoose from "mongoose";
import { Branch, Member, User } from "@/models";
import { AuthenticatedContext } from "./rbac";

/**
 * Resolve branch scoping safely on the server.
 * - Owner: may select any active/existing branch of their own gym, or pass "all" (returns undefined for all branches).
 *   If an invalid or foreign-gym branchId is passed, ignores it and falls back to auth.branchId.
 * - Manager / Receptionist / Trainer: may only view branches in their own user.branchIds.
 *   Any unauthorized or foreign ?branchId= is ignored and replaced with their own branch.
 */
export async function resolveBranchScope(
  auth: AuthenticatedContext,
  input?: URLSearchParams | string | null
): Promise<string | undefined> {
  const requested =
    typeof input === "string" ? input.trim() : input?.get("branchId")?.trim() || null;

  if (auth.role === "owner") {
    if (requested === "all") {
      return undefined;
    }
    if (requested && mongoose.Types.ObjectId.isValid(requested)) {
      const ownBranch = await Branch.findOne({ _id: requested, gymId: auth.gymId })
        .select("_id")
        .lean();
      if (ownBranch) {
        return ownBranch._id.toString();
      }
      // Foreign or invalid branchId requested -> ignore and fall back to owner's default branch
      return auth.branchId;
    }
    return auth.branchId;
  }

  // Non-owners (manager, receptionist, trainer): verify against User.branchIds in DB
  const user = await User.findOne({ _id: auth.userId, gymId: auth.gymId })
    .select("branchIds")
    .lean();

  const allowedBranchIds = (user?.branchIds || []).map((id) => id.toString());

  if (requested && allowedBranchIds.includes(requested)) {
    return requested;
  }

  if (allowedBranchIds.length > 0) {
    return allowedBranchIds[0];
  }

  return auth.branchId;
}

/**
 * Fetch IDs of soft-deleted members for a gym so aggregates, lists, and reports
 * exclude them without deleting their underlying financial/audit documents.
 */
export async function getDeletedMemberIds(gymId: string): Promise<mongoose.Types.ObjectId[]> {
  const deleted = await Member.find({ gymId, isDeleted: true }).select("_id").lean();
  return deleted.map((m) => m._id as mongoose.Types.ObjectId);
}
