export type TurnstileAction = "registration" | "signin" | "signup" | "mfa";

export function turnstileErrorMessage(code: string) {
  if (code === "110200")
    return "Security check is not configured for this website (110200). Please contact support.";
  if (["110100", "110110", "400020", "400021", "400070"].includes(code))
    return `Security check configuration needs attention (${code}). Please contact support.`;
  return "Security check could not finish. Please retry or check your browser and connection.";
}
