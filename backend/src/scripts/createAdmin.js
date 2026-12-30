import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { withTransaction, closePool } from '../config/database.js';
import {
  assertLocalDevelopmentTarget,
  lockSuperAdminRole,
  validateBootstrapPassword,
} from './adminBootstrapGuard.js';

function promptQuestion(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

function promptSecret(question) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Interactive terminal input is required; credentials cannot be supplied by command-line arguments or environment variables.');
  }

  return new Promise((resolve, reject) => {
    let value = '';
    const stdin = process.stdin;

    function finish(error) {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    }

    function onData(chunk) {
      for (const character of chunk) {
        if (character === '\u0003') {
          finish(new Error('Password entry cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
        } else if (character >= ' ') {
          value += character;
        }
      }
    }

    process.stdout.write(question);
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function main() {
  assertLocalDevelopmentTarget(env);
  if (process.argv.length > 2) {
    throw new Error('This one-time bootstrap command accepts no arguments. Run it interactively and enter credentials at the prompts.');
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Run this command from an interactive local terminal.');
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let fullName;
  let email;
  try {
    fullName = await promptQuestion(rl, 'Full name: ');
    email = await promptQuestion(rl, 'Admin email: ');
  } finally {
    rl.close();
  }

  const password = await promptSecret('Admin password (min 12 characters; hidden): ');
  const passwordConfirmation = await promptSecret('Confirm admin password: ');
  if (password !== passwordConfirmation) {
    throw new Error('The passwords do not match.');
  }
  validateBootstrapPassword(password);

  fullName = fullName.trim();
  email = email.trim().toLowerCase();
  if (fullName.length < 2) {
    throw new Error('Admin full name must contain at least 2 characters.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid admin email is required.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const created = await withTransaction(async (conn) => {
    const roleId = await lockSuperAdminRole(conn);
    const [userResult] = await conn.execute(
      'INSERT INTO admin_users (full_name, email, password_hash, is_active) VALUES (?, ?, ?, 1)',
      [fullName, email, passwordHash]
    );
    const adminId = Number(userResult.insertId);
    await conn.execute(
      'INSERT INTO admin_user_roles (admin_user_id, role_id) VALUES (?, ?)',
      [adminId, roleId]
    );
    return adminId;
  });

  console.log(`Initial Super Admin created successfully (admin ID ${created}).`);
}

try {
  await main();
} catch (error) {
  console.error('Failed to create initial Super Admin:', error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
