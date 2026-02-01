import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function getRecoveryColor(score: number): string {
  if (score >= 67) return 'text-green-500';
  if (score >= 34) return 'text-yellow-500';
  return 'text-red-500';
}

export function getRecoveryBgColor(score: number): string {
  if (score >= 67) return 'bg-green-500';
  if (score >= 34) return 'bg-yellow-500';
  return 'bg-red-500';
}

export function getRecoveryLabel(score: number): string {
  if (score >= 67) return 'High';
  if (score >= 34) return 'Moderate';
  return 'Low';
}

export function getMacroColor(type: 'protein' | 'carbs' | 'fat' | 'calories'): string {
  switch (type) {
    case 'protein':
      return 'bg-blue-500';
    case 'carbs':
      return 'bg-yellow-500';
    case 'fat':
      return 'bg-purple-500';
    case 'calories':
      return 'bg-green-500';
    default:
      return 'bg-gray-500';
  }
}
