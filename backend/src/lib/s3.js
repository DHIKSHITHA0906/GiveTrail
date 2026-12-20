'use strict';
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const s3 = new S3Client({});

function bucket(logical) {
  const name = logical === 'docs' ? process.env.DOCS_BUCKET : process.env.PROOFS_BUCKET;
  if (!name) throw new Error(`Missing bucket env var for ${logical}`);
  return name;
}

// The browser MUST send the same Content-Type header when it PUTs to this URL.
function presignPut(logical, key, contentType, expiresIn = 300) {
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: bucket(logical), Key: key, ContentType: contentType }),
    { expiresIn }
  );
}

function presignGet(logical, key, expiresIn = 300) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket(logical), Key: key }), { expiresIn });
}

// Returns { ContentLength, ContentType } or null when the object does not exist.
async function head(logical, key) {
  try {
    return await s3.send(new HeadObjectCommand({ Bucket: bucket(logical), Key: key }));
  } catch (e) {
    if (e.name === 'NotFound' || (e.$metadata && e.$metadata.httpStatusCode === 404)) return null;
    throw e;
  }
}

module.exports = { s3, bucket, presignPut, presignGet, head };
