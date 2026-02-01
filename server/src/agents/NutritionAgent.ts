import { BaseAgent } from './BaseAgent.js';
import { MealModel } from '../models/MealModel.js';
import { UserModel } from '../models/UserModel.js';
import { FoodItem, Meal, Goals } from '../types/index.js';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';

interface MealAnalysis {
  foods: FoodItem[];
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  total_fiber: number;
  confidence: number;
  notes: string;
}

export class NutritionAgent extends BaseAgent {
  private systemPrompt = `You are an expert nutritionist and food recognition specialist. Your task is to analyze meal photos and estimate nutritional content.

For each food item you identify:
1. Estimate the portion size based on visual cues (plate size, utensils, common serving sizes)
2. Calculate macronutrients: calories, protein, carbs, fat, fiber
3. Provide a confidence score (0-1) based on image clarity and estimation certainty

Guidelines:
- Be conservative with portion estimates - people often underestimate portions
- Account for hidden ingredients (oils, sauces, butter used in cooking)
- Consider cooking methods that add calories (fried vs grilled)
- If uncertain about a food item, provide a range and use the midpoint

Respond in JSON format:
{
  "foods": [
    {
      "name": "string",
      "quantity": number,
      "unit": "g" | "oz" | "cup" | "piece" | "serving",
      "calories": number,
      "protein": number,
      "carbs": number,
      "fat": number,
      "fiber": number
    }
  ],
  "total_calories": number,
  "total_protein": number,
  "total_carbs": number,
  "total_fat": number,
  "total_fiber": number,
  "confidence": number (0-1),
  "notes": "string with any observations or uncertainties"
}`;

  async analyzeMealPhoto(
    userId: string,
    photoPath: string,
    mealType?: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  ): Promise<Meal | null> {
    try {
      // Read image and convert to base64
      const imageBuffer = fs.readFileSync(photoPath);
      const base64Image = imageBuffer.toString('base64');
      const mimeType = this.getMimeType(photoPath);

      // Use GPT-4 Vision to analyze the image
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo',
        messages: [
          {
            role: 'system',
            content: this.systemPrompt,
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Please analyze this meal photo and estimate the nutritional content of each food item.',
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${base64Image}`,
                  detail: 'high',
                },
              },
            ],
          },
        ],
        max_tokens: 2000,
        response_format: { type: 'json_object' },
      });

      const analysisText = response.choices[0]?.message?.content || '';
      const analysis = this.parseJSON<MealAnalysis>(analysisText);

      if (!analysis) {
        console.error('Failed to parse meal analysis');
        return null;
      }

      // Create meal record
      const meal = await MealModel.create(userId, {
        meal_datetime: new Date().toISOString(),
        meal_type: mealType,
        photo_url: photoPath, // In production, this would be a cloud storage URL
        foods: analysis.foods,
        calories: analysis.total_calories,
        protein: analysis.total_protein,
        carbs: analysis.total_carbs,
        fat: analysis.total_fat,
        fiber: analysis.total_fiber,
        confidence: analysis.confidence,
        user_verified: false,
        notes: analysis.notes,
      });

      return meal;
    } catch (error) {
      console.error('NutritionAgent error:', error);
      return null;
    }
  }

  async analyzeTextDescription(
    userId: string,
    description: string,
    mealType?: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  ): Promise<Meal | null> {
    try {
      const response = await this.chat(
        this.systemPrompt,
        `Please estimate the nutritional content for this meal: ${description}`,
        { responseFormat: 'json' }
      );

      const analysis = this.parseJSON<MealAnalysis>(response);
      if (!analysis) return null;

      const meal = await MealModel.create(userId, {
        meal_datetime: new Date().toISOString(),
        meal_type: mealType,
        foods: analysis.foods,
        calories: analysis.total_calories,
        protein: analysis.total_protein,
        carbs: analysis.total_carbs,
        fat: analysis.total_fat,
        fiber: analysis.total_fiber,
        confidence: analysis.confidence,
        user_verified: false,
        notes: analysis.notes,
      });

      return meal;
    } catch (error) {
      console.error('NutritionAgent error:', error);
      return null;
    }
  }

  async getDailyProgress(userId: string): Promise<{
    consumed: { calories: number; protein: number; carbs: number; fat: number };
    targets: { calories: number; protein: number; carbs: number; fat: number };
    remaining: { calories: number; protein: number; carbs: number; fat: number };
    percentComplete: { calories: number; protein: number; carbs: number; fat: number };
    mealCount: number;
  }> {
    const today = new Date().toISOString().split('T')[0];

    const [dailyNutrition, goals] = await Promise.all([
      MealModel.getDailyNutrition(userId, today),
      UserModel.getGoals(userId),
    ]);

    const consumed = {
      calories: dailyNutrition?.total_calories || 0,
      protein: dailyNutrition?.total_protein || 0,
      carbs: dailyNutrition?.total_carbs || 0,
      fat: dailyNutrition?.total_fat || 0,
    };

    const targets = {
      calories: goals?.calorie_target || 2000,
      protein: goals?.protein_target || 150,
      carbs: goals?.carbs_target || 250,
      fat: goals?.fat_target || 65,
    };

    const remaining = {
      calories: Math.max(0, targets.calories - consumed.calories),
      protein: Math.max(0, targets.protein - consumed.protein),
      carbs: Math.max(0, targets.carbs - consumed.carbs),
      fat: Math.max(0, targets.fat - consumed.fat),
    };

    const percentComplete = {
      calories: Math.min(100, (consumed.calories / targets.calories) * 100),
      protein: Math.min(100, (consumed.protein / targets.protein) * 100),
      carbs: Math.min(100, (consumed.carbs / targets.carbs) * 100),
      fat: Math.min(100, (consumed.fat / targets.fat) * 100),
    };

    return {
      consumed,
      targets,
      remaining,
      percentComplete,
      mealCount: dailyNutrition?.meal_count || 0,
    };
  }

  async suggestNextMeal(userId: string): Promise<{
    suggestion: string;
    target_macros: { protein: number; carbs: number; fat: number; calories: number };
    meal_ideas: string[];
  }> {
    const progress = await this.getDailyProgress(userId);
    const healthProfile = await UserModel.getHealthProfile(userId);

    const prompt = `
Based on the user's remaining macros for today, suggest what they should eat for their next meal.

Remaining Targets:
- Calories: ${progress.remaining.calories}
- Protein: ${progress.remaining.protein}g
- Carbs: ${progress.remaining.carbs}g
- Fat: ${progress.remaining.fat}g

Meals eaten today: ${progress.mealCount}
Preferred protein sources: ${healthProfile?.preferred_protein_sources?.join(', ') || 'No preference'}
Dietary restrictions: ${healthProfile?.dietary_restrictions?.join(', ') || 'None'}

Provide a suggestion in JSON format:
{
  "suggestion": "Brief recommendation for next meal",
  "target_macros": {
    "protein": number,
    "carbs": number,
    "fat": number,
    "calories": number
  },
  "meal_ideas": ["idea1", "idea2", "idea3"]
}`;

    const response = await this.chat(this.systemPrompt, prompt, { responseFormat: 'json' });
    const suggestion = this.parseJSON<{
      suggestion: string;
      target_macros: { protein: number; carbs: number; fat: number; calories: number };
      meal_ideas: string[];
    }>(response);

    return suggestion || {
      suggestion: 'Focus on protein-rich foods to hit your daily target',
      target_macros: {
        protein: Math.round(progress.remaining.protein / 2),
        carbs: Math.round(progress.remaining.carbs / 2),
        fat: Math.round(progress.remaining.fat / 2),
        calories: Math.round(progress.remaining.calories / 2),
      },
      meal_ideas: ['Grilled chicken with vegetables', 'Salmon with rice', 'Greek yogurt with nuts'],
    };
  }

  private getMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    };
    return mimeTypes[ext] || 'image/jpeg';
  }
}
