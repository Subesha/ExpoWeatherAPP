import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Button,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

const API_KEY = process.env.EXPO_PUBLIC_WEATHER_API_KEY;



export default function HomeScreen() {
  const [city, setCity] = useState("");
  const [weather, setWeather] = useState<any>(null);
  const [aqi, setAqi] = useState<number | null>(null);
  const [hourly, setHourly] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const [bgImage, setBgImage] = useState(
    require("../../assets/images/Sunny_pic.jpg")
  );

  /* ===================== INTERNET STATUS ===================== */
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(!state.isConnected);
    });
    return () => unsubscribe();
  }, []);

  /* ===================== APP START ===================== */
  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    await detectLocationAndFetchWeather();
    const savedCity = await AsyncStorage.getItem("LAST_CITY");
    if (!weather && savedCity) {
      setCity(savedCity);
      fetchWeatherByCity(savedCity);
    }
  };

  /* ===================== STORAGE HELPERS ===================== */

  const cityKey = (cityName: string) =>
    `WEATHER_${cityName.toLowerCase()}`;

  const saveCityToStorage = async (cityName: string) => {
    try {
      await AsyncStorage.setItem("LAST_CITY", cityName);
    } catch {}
  };

  const saveWeatherToCache = async (
    cityName: string,
    data: any,
    aqiData: number | null,
    hourlyData: any[]
  ) => {
    try {
      await AsyncStorage.setItem(
        cityKey(cityName),
        JSON.stringify({
          weather: data,
          aqi: aqiData,
          hourly: hourlyData,
        })
      );
    } catch {}
  };

  const loadWeatherFromCacheByCity = async (cityName: string) => {
    try {
      const cached = await AsyncStorage.getItem(cityKey(cityName));
      if (!cached) {
        setError("This city is not available offline");
        return;
      }

      const data = JSON.parse(cached);
      setWeather(data.weather);
      setAqi(data.aqi);
      setHourly(data.hourly);
      updateBackground(data.weather);
    } catch {
      setError("Failed to load offline data");
    }
  };

  /* ===================== AUTO LOCATION ===================== */
  const detectLocationAndFetchWeather = async () => {
    try {
      setLoading(true);

      const { status } =
        await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLoading(false);
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = location.coords;

      const address = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (address.length > 0 && address[0].city) {
        setCity(address[0].city);
        fetchWeatherByCity(address[0].city);
      }

      setLoading(false);
    } catch {
      setLoading(false);
    }
  };

  /* ===================== BACKGROUND ===================== */
  const updateBackground = (weatherData: any) => {
    const condition = weatherData.weather[0].main;
    const icon = weatherData.weather[0].icon;
    const isNight = icon.includes("n");

    if (condition === "Clear") {
      setBgImage(
        isNight
          ? require("../../assets/images/night_image.jpg")
          : require("../../assets/images/Sunny_pic.jpg")
      );
    } else if (condition === "Clouds") {
      setBgImage(
        isNight
          ? require("../../assets/images/night_cloudy.jpg")
          : require("../../assets/images/cloudy_image.jpg")
      );
    } else if (condition === "Rain" || condition === "Drizzle") {
      setBgImage(require("../../assets/images/rain_image.jpg"));
    } else if (condition === "Snow") {
      setBgImage(require("../../assets/images/snow_image.jpg"));
    } else if (condition === "Thunderstorm") {
      setBgImage(require("../../assets/images/thunderstorm.jpg"));
    } else if (condition === "Mist" || condition === "Fog") {
      setBgImage(require("../../assets/images/foggy_image.jpg"));
    } else {
      setBgImage(require("../../assets/images/Sunny_pic.jpg"));
    }
  };

  /* ===================== WEATHER FETCH ===================== */
  const fetchWeatherByCity = (cityName: string) => {
    if (isOffline) {
      setError("Offline — showing cached data if available");
      loadWeatherFromCacheByCity(cityName);
      return;
    }

    setLoading(true);
    setError(null);

    fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${cityName}&units=metric&appid=${API_KEY}`
    )
      .then((res) => res.json())
      .then((json) => {
        if (json.cod !== 200) {
          setError(json.message);
          setLoading(false);
          return;
        }

        setWeather(json);
        updateBackground(json);
        saveCityToStorage(cityName);

        const { lat, lon } = json.coord;

        fetch(
          `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`
        )
          .then((res) => res.json())
          .then((aqiJson) => {
            const aqiValue = aqiJson.list[0].main.aqi;
            setAqi(aqiValue);

            fetch(
              `https://api.openweathermap.org/data/2.5/forecast?q=${cityName}&units=metric&appid=${API_KEY}`
            )
              .then((res) => res.json())
              .then((forecastJson) => {
                const hourlyData = forecastJson.list.slice(0, 6);
                setHourly(hourlyData);

                saveWeatherToCache(
                  cityName,
                  json,
                  aqiValue,
                  hourlyData
                );

                setLoading(false);
              });
          });
      })
      .catch(() => {
        setError("Network error");
        setLoading(false);
      });
  };

  /* ===================== BUTTON HANDLER ===================== */
  const fetchWeather = () => {
    if (!city.trim()) {
      setError("Please enter a city name");
      return;
    }
    fetchWeatherByCity(city);
  };

  const getAqiLabel = (aqi: number) => {
    switch (aqi) {
      case 1:
        return "Good 🟢";
      case 2:
        return "Fair 🟡";
      case 3:
        return "Moderate 🟠";
      case 4:
        return "Poor 🔴";
      case 5:
        return "Very Poor ⚫";
      default:
        return "Unknown";
    }
  };
  const formatTime = (unixTime: number) => {
  return new Date(unixTime * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};


  /* ===================== UI ===================== */
  return (
    <ImageBackground source={bgImage} style={styles.background}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.heading}>Weather App 🌤️</Text>

        {isOffline && (
          <Text style={styles.offline}>
            ⚠ Offline mode — cached cities only
          </Text>
        )}

        <TextInput
          style={styles.input}
          placeholder="Enter city name"
          value={city}
          onChangeText={setCity}
        />

        <Button title="GET WEATHER" onPress={fetchWeather} />

        {loading && <ActivityIndicator size="large" />}

        {error && <Text style={styles.error}>{error}</Text>}

        {weather && (
         <View style={styles.card}>
         <Text style={styles.city}>{weather.name}</Text>

         <Text style={styles.condition}>
          🌥 Condition: {weather.weather[0].main}
        </Text>

        <Text>🌡 Temperature: {weather.main.temp} °C</Text>
        <Text>🤗 Feels Like: {weather.main.feels_like} °C</Text>

        <Text>💧 Humidity: {weather.main.humidity} %</Text>
        <Text>🌬 Wind Speed: {weather.wind.speed} m/s</Text>

        <Text>📈 Pressure: {weather.main.pressure} hPa</Text>

        <Text>
        🌅 Sunrise: {formatTime(weather.sys.sunrise)}
        </Text>
        <Text>
        🌇 Sunset: {formatTime(weather.sys.sunset)}
       </Text>

       {aqi !== null && (
         <Text style={styles.aqi}>
           🌫 AQI: {aqi} ({getAqiLabel(aqi)})
    </Text>
  )}
</View>

        )}

        {/* ===================== HOURLY FORECAST ===================== */}
        {hourly.length > 0 && (
          <View style={styles.hourlyContainer}>
            <Text style={styles.hourlyTitle}>Hourly Forecast</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {hourly.map((item, index) => (
                <View key={index} style={styles.hourlyItem}>
                  <Text style={styles.hourText}>
                    {new Date(item.dt * 1000).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                  <Text style={styles.tempText}>
                    {item.main.temp}°C
                  </Text>
                  <Text style={styles.descText}>
                    {item.weather[0].main}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>
    </ImageBackground>
  );
}

/* ===================== STYLES ===================== */
const styles = StyleSheet.create({
  background: { flex: 1 },
  container: { padding: 20 },

  heading: {
    fontSize: 26,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 10,
  },

  offline: {
    color: "red",
    textAlign: "center",
    marginBottom: 10,
  },

  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#fff",
    marginBottom: 10,
  },

  card: {
    marginTop: 20,
    padding: 16,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 10,
  },

  city: { fontSize: 20, fontWeight: "bold" },
  condition: { marginBottom: 6 },

  aqi: { marginTop: 10, fontWeight: "bold" },
  error: { color: "red", textAlign: "center" },

  /* HOURLY */
  hourlyContainer: { marginTop: 25 },
  hourlyTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 10,
  },
  hourlyItem: {
    backgroundColor: "rgba(255,255,255,0.9)",
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
    marginRight: 10,
    width: 80,
  },
  hourText: { fontSize: 12, fontWeight: "bold" },
  tempText: { fontSize: 14, fontWeight: "bold" },
  descText: { fontSize: 11, textAlign: "center" },
});
