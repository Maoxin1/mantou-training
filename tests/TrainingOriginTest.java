package app.mantou.sleep.bridge;

import java.util.Objects;

public final class TrainingOriginTest {
  private static void expect(String expected, String actual) {
    if (!Objects.equals(expected, actual)) throw new AssertionError("Unexpected training origin: " + actual);
  }

  public static void main(String[] args) {
    String current = "https://train.bymantou.com";
    String original = "https://mantou-training-offline.vercel.app";
    String preview = "https://preview.example";
    for (String production : new String[]{current, original}) {
      expect(current, TrainingOrigin.returnOrigin(production, current));
      expect(original, TrainingOrigin.returnOrigin(production, original));
      expect(null, TrainingOrigin.returnOrigin(production, preview));
      expect(null, TrainingOrigin.returnOrigin(production, null));
      expect(null, TrainingOrigin.returnOrigin(preview, production));
      expect(original, TrainingOrigin.activityPreferencesOrigin(production));
    }
    expect(preview, TrainingOrigin.returnOrigin(preview, preview));
    expect(preview, TrainingOrigin.activityPreferencesOrigin(preview));
  }
}
