import React from 'react';
import { SafeAreaView, StyleSheet, StatusBar } from 'react-native';
import { WebView } from 'react-native-webview';

// আপনার HTML এবং CSS কোড এখানে লিখুন
const myHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: Arial, sans-serif;
      background-color: #f0f4f8;
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      margin: 0;
    }
    .card {
      background: white;
      padding: 24px;
      border-radius: 12px;
      text-align: center;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      width: 80%;
    }
    h1 {
      color: #2563eb;
      margin-bottom: 10px;
    }
    p {
      color: #475569;
    }
    button {
      margin-top: 16px;
      padding: 12px 24px;
      background-color: #2563eb;
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 16px;
    }
  </style>
</head>
<body>
  // <div class="card">
  //   <h1>হ্যালো!</h1>
  //   <p>এটি HTML ও CSS দিয়ে তৈরি আমার Android অ্যাপ।</p>
  //   <button onclick="alert('বাটন কাজ করছে!')">ক্লিক করুন</button>
  // </div>

  <header>
    <h3>Hello World</h3>
  </header>
  <main>

  </main>

  <footer>

  </footer>
</body>
</html>
`;

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <WebView
        originWhitelist={['*']}
        source={{ html: myHtml }}
        javaScriptEnabled={true}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,

  },
});
