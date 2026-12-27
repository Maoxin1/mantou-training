package app.mantou.sleep.bridge;

final class TrainingOrigin {
  private static final String CURRENT = "https://train.bymantou.com";
  private static final String ORIGINAL = "https://mantou-training-offline.vercel.app";

  private static boolean isProduction(String site) {
    return CURRENT.equals(site) || ORIGINAL.equals(site);
  }

  // Chrome keeps the pending request and its encryption key on the initiating origin.
  static String returnOrigin(String buildSite, String requestSite) {
    if (buildSite.equals(requestSite) || (isProduction(buildSite) && isProduction(requestSite))) {
      return requestSite;
    }
    return null;
  }

  static String activityPreferencesOrigin(String buildSite) {
    return isProduction(buildSite) ? ORIGINAL : buildSite;
  }
}
