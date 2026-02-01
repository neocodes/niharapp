import db from './connection.js';
import { schema } from './schema.js';

console.log('Running database migrations...');

try {
  // Execute schema
  db.exec(schema);
  console.log('✓ Database schema created successfully');
} catch (error) {
  console.error('✗ Migration failed:', error);
  process.exit(1);
}

console.log('✓ All migrations completed');
process.exit(0);
