# Tornado Video Editor — ProGuard rules.
# AdMob (com.google.android.gms.ads) requires these rules when minification is
# enabled. The current build ships with minifyEnabled=false, but the rules are
# kept so enabling minification later does not break ads.

-keep public class com.google.android.gms.ads.** {
   public *;
}
-keep public class com.google.ads.** {
   public *;
}
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn com.google.android.gms.ads.**
