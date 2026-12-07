package app.mantou.sleep.bridge;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.util.Base64;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONArray;
import org.json.JSONObject;

public final class ActivitySyncJob extends JobService {
  private static final int PERIODIC = 201, INITIAL = 202;
  private final ExecutorService network = Executors.newSingleThreadExecutor();
  private final java.util.Set<JobParameters> running = new java.util.HashSet<>();

  static SharedPreferences preferences(Context context) {
    // Keep the write-only key in Android private storage for this site. App backup is disabled.
    String site = Base64.encodeToString(TrainingOrigin.activityPreferencesOrigin(BuildOrigin.URL).getBytes(StandardCharsets.UTF_8),
      Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    return context.getSharedPreferences("activity-energy-" + site, MODE_PRIVATE);
  }

  static boolean schedule(Context context) {
    var scheduler = context.getSystemService(JobScheduler.class);
    var service = new ComponentName(context, ActivitySyncJob.class);
    var periodic = new JobInfo.Builder(PERIODIC, service).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
      .setPersisted(true).setPeriodic(6 * 3600000L).build();
    var initial = new JobInfo.Builder(INITIAL, service).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build();
    if (scheduler.schedule(periodic) != JobScheduler.RESULT_SUCCESS) return false;
    scheduler.schedule(initial);
    return true;
  }

  static void disconnect(Context context) {
    preferences(context).edit().remove("token").remove("pendingToken").apply();
    var scheduler = context.getSystemService(JobScheduler.class);
    scheduler.cancel(PERIODIC);
    scheduler.cancel(INITIAL);
  }

  private void complete(JobParameters params, boolean retry) {
    if (running.remove(params)) jobFinished(params, retry);
  }

  @Override public boolean onStartJob(JobParameters params) {
    String token = preferences(this).getString("token", "");
    if (token.isEmpty() || checkSelfPermission(ActivityEnergy.READ) != PackageManager.PERMISSION_GRANTED ||
        checkSelfPermission(ActivityEnergy.BACKGROUND) != PackageManager.PERMISSION_GRANTED) return false;
    running.add(params);
    long sampledAt = System.currentTimeMillis();
    ActivityEnergy.recent(this, sampledAt, days -> {
      if (!running.contains(params)) return;
      network.execute(() -> {
        int code = upload(token, sampledAt, days);
        getMainExecutor().execute(() -> {
          if (code == 401 && token.equals(preferences(this).getString("token", ""))) disconnect(this);
          complete(params, code == 0 || code == 429 || code >= 500);
        });
      });
    }, () -> complete(params, true));
    return true;
  }

  private static int upload(String token, long sampledAt, Map<LocalDate, Double> days) {
    HttpURLConnection connection = null;
    try {
      var entries = new JSONArray();
      for (var item : days.entrySet()) {
        entries.put(new JSONObject().put("day", item.getKey().toString()).put("kcal", item.getValue()));
      }
      byte[] body = new JSONObject().put("sampledAt", sampledAt).put("days", entries)
        .toString().getBytes(StandardCharsets.UTF_8);
      connection = (HttpURLConnection) URI.create(BuildOrigin.URL + "/api/activity-energy").toURL().openConnection();
      connection.setInstanceFollowRedirects(false);
      connection.setConnectTimeout(10000);
      connection.setReadTimeout(12000);
      connection.setRequestMethod("PUT");
      connection.setRequestProperty("Authorization", "Bearer " + token);
      connection.setRequestProperty("Content-Type", "application/json");
      connection.setFixedLengthStreamingMode(body.length);
      connection.setDoOutput(true);
      try (var stream = connection.getOutputStream()) { stream.write(body); }
      return connection.getResponseCode();
    } catch (Exception error) {
      return 0;
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  @Override public boolean onStopJob(JobParameters params) {
    running.remove(params);
    return true;
  }

  @Override public void onDestroy() {
    running.clear();
    network.shutdownNow();
    super.onDestroy();
  }
}
