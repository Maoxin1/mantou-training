package app.mantou.sleep.bridge;

import android.content.Context;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.units.Energy;
import android.os.OutcomeReceiver;
import java.time.LocalDate;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Consumer;

final class ActivityEnergy {
  static final String READ = "android.permission.health.READ_ACTIVE_CALORIES_BURNED";
  static final String BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
  // On the paired phone, Health Sync writes Active Calories. Samsung Health writes Total Calories separately.
  private static final String HEALTH_SYNC = "nl.appyhapps.healthsync";
  private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

  static void recent(Context context, long sampledAt, Consumer<Map<LocalDate, Double>> done, Runnable failed) {
    LocalDate yesterday = Instant.ofEpochMilli(sampledAt).atZone(ZONE).toLocalDate().minusDays(1);
    readDay(context, yesterday.minusDays(6), yesterday, new LinkedHashMap<>(), done, failed);
  }

  private static void readDay(Context context, LocalDate day, LocalDate last,
      Map<LocalDate, Double> days, Consumer<Map<LocalDate, Double>> done, Runnable failed) {
    if (day.isAfter(last)) {
      done.accept(days);
      return;
    }
    var window = new TimeInstantRangeFilter.Builder()
      .setStartTime(day.atStartOfDay(ZONE).toInstant())
      .setEndTime(day.plusDays(1).atStartOfDay(ZONE).toInstant()).build();
    var metric = ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL;
    var request = new AggregateRecordsRequest.Builder<Energy>(window)
      .addAggregationType(metric)
      .addDataOriginsFilter(new DataOrigin.Builder().setPackageName(HEALTH_SYNC).build())
      .build();
    try {
      context.getSystemService(HealthConnectManager.class).aggregate(request, context.getMainExecutor(),
        new OutcomeReceiver<AggregateRecordsResponse<Energy>, HealthConnectException>() {
          @Override public void onResult(AggregateRecordsResponse<Energy> response) {
            var value = response.get(metric);
            if (value != null) days.put(day, value.getInCalories() / 1000.0);
            readDay(context, day.plusDays(1), last, days, done, failed);
          }
          @Override public void onError(HealthConnectException error) {
            failed.run();
          }
        });
    } catch (RuntimeException error) {
      failed.run();
    }
  }
}
