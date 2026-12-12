import {
  changeOwnPassword,
  getOwnProfile,
  updateOwnProfile
} from "../services/profileService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { clearSessionCookies } from "../utils/cookies.js";

function success(response, data) {
  return response.status(200).json({ success: true, data });
}

export const getProfile = asyncHandler(async (request, response) => {
  const user = await getOwnProfile(request.auth.userId);
  response.set("Cache-Control", "no-store");
  return success(response, { user });
});

export const updateProfile = asyncHandler(async (request, response) => {
  const user = await updateOwnProfile(request.auth.userId, request.validatedBody.name);
  response.set("Cache-Control", "no-store");
  return success(response, { user });
});

export const changePassword = asyncHandler(async (request, response) => {
  await changeOwnPassword(request.auth.userId, request.validatedBody);
  clearSessionCookies(response);
  response.set("Cache-Control", "no-store");
  return success(response, {
    message: "Password changed. Sign in again with your new password."
  });
});
