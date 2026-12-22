import mongoose from 'mongoose';

/**
 * Connect to MongoDB using the MONGODB_URI environment variable.
 * The connection string lives in .env and is never sent to the browser.
 */
export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is missing. Copy .env.example to .env and add your MongoDB connection string.'
    );
  }

  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB connected: ${connection.connection.host}`);
  return connection;
}

export async function disconnectDB() {
  await mongoose.connection.close();
}
