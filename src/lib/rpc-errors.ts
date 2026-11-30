// Client-safe: maps exceptions raised by our Postgres RPCs (see supabase/migrations) to messages
export const RPC_ERRORS: Record<string, { status: number; message: string }> = {
  not_authenticated: { status: 401, message: 'Please sign in again.' },
  identifier_required: { status: 400, message: 'Enter a username or email.' },
  space_not_found_or_forbidden: { status: 403, message: 'You are not a member of that space.' },
  cannot_invite_to_personal_space: { status: 400, message: 'Personal spaces cannot be shared. Create a couple or circle space first.' },
  user_not_found: { status: 404, message: 'No account found. Ask them to sign up first, then invite by @username or exact email.' },
  cannot_invite_self: { status: 400, message: 'You cannot invite yourself.' },
  couple_space_full: { status: 409, message: 'A couple space can only have two people.' },
  invitation_not_found: { status: 404, message: 'That invitation no longer exists.' },
  not_a_member: { status: 404, message: 'You are not a member of that space.' },
  cannot_leave_personal_space: { status: 400, message: 'You cannot leave your personal space.' },
  invalid_code: { status: 404, message: 'That code is not valid.' },
  // public booking
  slot_unavailable: { status: 409, message: 'That time is already taken. Pick another open slot.' },
  too_many_requests: { status: 429, message: 'This person has received too many requests today. Try again tomorrow.' },
  in_the_past: { status: 400, message: 'Pick a time in the future.' },
  too_far_ahead: { status: 400, message: 'Pick a time within the next 6 months.' },
  too_long: { status: 400, message: 'Requests can be at most 12 hours long.' },
  invalid_range: { status: 400, message: 'End time must be after start time.' },
  range_too_large: { status: 400, message: 'Date range too large.' },
  invalid_name: { status: 400, message: 'Please enter your name.' },
  invalid_title: { status: 400, message: 'Please describe the plan (max 120 characters).' },
  note_too_long: { status: 400, message: 'Note is too long (max 500 characters).' },
  user_not_bookable: { status: 404, message: 'This schedule is not accepting requests.' },
};

export function rpcErrorKey(err: { message?: string } | null | undefined): string | undefined {
  return Object.keys(RPC_ERRORS).find((k) => err?.message?.includes(k));
}

export function rpcErrorMessage(err: { message?: string } | null | undefined): string {
  const key = rpcErrorKey(err);
  return key ? RPC_ERRORS[key].message : 'Something went wrong. Please try again.';
}
