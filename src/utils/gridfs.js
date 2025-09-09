const mongoose = require('mongoose');
const { Readable } = require('stream');

let bucket = null;

function getBucket() {
  const conn = mongoose.connection;
  if (!conn || conn.readyState !== 1) {
    throw new Error('MongoDB connection is not ready');
  }
  if (!bucket) {
    bucket = new mongoose.mongo.GridFSBucket(conn.db, {
      bucketName: 'profilePhotos'
    });
  }
  return bucket;
}

async function findFileById(id) {
  const _id = new mongoose.Types.ObjectId(String(id));
  const files = await getBucket().find({ _id }).toArray();
  return files && files[0];
}

async function uploadBuffer({ buffer, filename, contentType, metadata = {} }) {
  const bucket = getBucket();
  return new Promise((resolve, reject) => {
    const readStream = Readable.from(buffer);
    const uploadStream = bucket.openUploadStream(filename, {
      contentType,
      metadata
    });

    uploadStream.once('finish', () => {
      // Return the file info with the generated _id
      resolve({
        _id: uploadStream.id,
        filename: uploadStream.filename,
        contentType: uploadStream.options?.contentType,
        metadata: uploadStream.options?.metadata
      });
    });
    uploadStream.once('error', reject);

    readStream.pipe(uploadStream);
  });
}

async function deleteFileById(id) {
  const bucket = getBucket();
  const _id = new mongoose.Types.ObjectId(String(id));
  try {
    await bucket.delete(_id);
  } catch (err) {
    // ignore not found errors
    if (String(err).includes('FileNotFound')) return;
    throw err;
  }
}

function openDownloadStreamById(id) {
  const bucket = getBucket();
  const _id = new mongoose.Types.ObjectId(String(id));
  return bucket.openDownloadStream(_id);
}

module.exports = {
  getBucket,
  findFileById,
  uploadBuffer,
  deleteFileById,
  openDownloadStreamById
};

