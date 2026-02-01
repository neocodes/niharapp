import { BaseAgent } from './BaseAgent.js';
import { InventoryModel, ShoppingListModel } from '../models/InventoryModel.js';
import { UserModel } from '../models/UserModel.js';
import { InventoryItem, ShoppingItem, Inventory, ShoppingList } from '../types/index.js';
import fs from 'fs';
import path from 'path';

interface InventoryAnalysis {
  items: InventoryItem[];
  confidence: number;
  notes: string;
}

interface ShoppingRecommendation {
  items: ShoppingItem[];
  reasoning: string;
  estimated_total: number;
}

export class PantryAgent extends BaseAgent {
  private inventorySystemPrompt = `You are an expert at identifying food items in refrigerator and pantry photos. Your task is to:

1. Identify all visible food items
2. Estimate quantities based on visual cues
3. Categorize items (protein, carbs, vegetables, fruits, dairy, condiments, other)
4. Estimate how many servings are available

Guidelines:
- Look for items in containers, bags, and packages
- Note brand names if visible for accuracy
- Estimate freshness based on appearance
- Be thorough - check all shelves, drawers, and door compartments

Respond in JSON format:
{
  "items": [
    {
      "name": "string",
      "quantity": number,
      "unit": "pieces" | "lbs" | "oz" | "container" | "bag" | "bottle",
      "category": "protein" | "carbs" | "vegetables" | "fruits" | "dairy" | "condiments" | "other",
      "estimated_servings": number
    }
  ],
  "confidence": number (0-1),
  "notes": "string with observations about inventory state"
}`;

  private shoppingSystemPrompt = `You are a nutrition-focused meal planner and shopping assistant. Based on:
1. Current inventory
2. User's protein target and calorie goals
3. Days to plan for
4. Dietary preferences and restrictions

Generate a shopping list that:
- Prioritizes protein sources to hit daily targets
- Includes complementary vegetables and carbs
- Avoids items already in inventory
- Focuses on whole, unprocessed foods
- Considers shelf life and meal prep efficiency

Respond in JSON format:
{
  "items": [
    {
      "name": "string",
      "quantity": number,
      "unit": "string",
      "category": "string",
      "priority": "high" | "medium" | "low",
      "estimated_price": number
    }
  ],
  "reasoning": "string explaining the shopping strategy",
  "estimated_total": number
}`;

  async analyzeFridgePhoto(userId: string, photoPath: string): Promise<Inventory | null> {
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
            content: this.inventorySystemPrompt,
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Please analyze this refrigerator/pantry photo and identify all food items with quantities.',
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
      const analysis = this.parseJSON<InventoryAnalysis>(analysisText);

      if (!analysis) {
        console.error('Failed to parse inventory analysis');
        return null;
      }

      // Save inventory
      const inventory = await InventoryModel.create(
        userId,
        analysis.items,
        photoPath,
        analysis.confidence
      );

      return inventory;
    } catch (error) {
      console.error('PantryAgent error:', error);
      return null;
    }
  }

  async generateShoppingList(
    userId: string,
    daysToplan: number = 3
  ): Promise<ShoppingList | null> {
    try {
      // Gather context
      const [inventory, goals, healthProfile] = await Promise.all([
        InventoryModel.getLatest(userId),
        UserModel.getGoals(userId),
        UserModel.getHealthProfile(userId),
      ]);

      // Calculate protein needs
      const dailyProteinTarget = goals?.protein_target || 150;
      const totalProteinNeeded = dailyProteinTarget * daysToplan;

      // Estimate protein from current inventory
      const proteinInInventory = this.estimateProteinInInventory(inventory?.items || []);
      const proteinShortfall = Math.max(0, totalProteinNeeded - proteinInInventory);

      const prompt = `
Generate a shopping list for the next ${daysToplan} days based on the following:

## Current Inventory
${inventory?.items.map(i => `- ${i.name}: ${i.quantity} ${i.unit} (~${i.estimated_servings} servings)`).join('\n') || 'Inventory not scanned yet'}

## Nutritional Targets
- Daily Protein Target: ${dailyProteinTarget}g
- Total Protein Needed (${daysToplan} days): ${totalProteinNeeded}g
- Estimated Protein in Inventory: ${proteinInInventory}g
- Protein Shortfall: ${proteinShortfall}g
- Daily Calorie Target: ${goals?.calorie_target || 2000}

## User Preferences
- Preferred Protein Sources: ${healthProfile?.preferred_protein_sources?.join(', ') || 'chicken, beef, eggs, fish'}
- Dietary Restrictions: ${healthProfile?.dietary_restrictions?.join(', ') || 'None'}
- Preferred Store: ${healthProfile?.grocery_store_preference || 'Any'}

## Goals
- Goal Type: ${goals?.goal_type || 'maintain'}

Please generate a focused shopping list that prioritizes protein sources to meet the shortfall, then adds necessary vegetables and other items.`;

      const response = await this.chat(this.shoppingSystemPrompt, prompt, {
        responseFormat: 'json',
      });

      const recommendation = this.parseJSON<ShoppingRecommendation>(response);
      if (!recommendation) return null;

      // Create shopping list
      const shoppingList = await ShoppingListModel.create(
        userId,
        recommendation.items,
        healthProfile?.grocery_store_preference,
        recommendation.reasoning
      );

      return shoppingList;
    } catch (error) {
      console.error('PantryAgent shopping list error:', error);
      return null;
    }
  }

  async getMissingItems(userId: string, daysToplan: number = 3): Promise<{
    missing_items: ShoppingItem[];
    protein_status: {
      needed: number;
      available: number;
      shortfall: number;
    };
    recommendation: string;
  }> {
    const [inventory, goals] = await Promise.all([
      InventoryModel.getLatest(userId),
      UserModel.getGoals(userId),
    ]);

    const dailyProteinTarget = goals?.protein_target || 150;
    const totalProteinNeeded = dailyProteinTarget * daysToplan;
    const proteinInInventory = this.estimateProteinInInventory(inventory?.items || []);
    const proteinShortfall = Math.max(0, totalProteinNeeded - proteinInInventory);

    // Generate quick shopping suggestions based on shortfall
    const missingItems: ShoppingItem[] = [];

    if (proteinShortfall > 0) {
      // Calculate protein sources needed
      const chickenBreastsNeeded = Math.ceil(proteinShortfall / 40); // ~40g protein per breast
      if (chickenBreastsNeeded > 0) {
        missingItems.push({
          name: 'Chicken Breast',
          quantity: chickenBreastsNeeded,
          unit: 'lbs',
          category: 'protein',
          priority: 'high',
          estimated_price: chickenBreastsNeeded * 4.99,
        });
      }

      // Add eggs as backup protein
      missingItems.push({
        name: 'Eggs (dozen)',
        quantity: Math.ceil(proteinShortfall / 72), // 72g protein per dozen
        unit: 'carton',
        category: 'protein',
        priority: 'high',
        estimated_price: 4.99,
      });
    }

    // Check for vegetables
    const veggies = inventory?.items.filter(i => i.category === 'vegetables') || [];
    if (veggies.length < 3) {
      missingItems.push({
        name: 'Mixed Vegetables',
        quantity: 2,
        unit: 'bag',
        category: 'vegetables',
        priority: 'medium',
        estimated_price: 3.99,
      });
    }

    let recommendation = '';
    if (proteinShortfall > 100) {
      recommendation = `You're significantly short on protein (${proteinShortfall}g needed). Priority: stock up on lean protein sources.`;
    } else if (proteinShortfall > 0) {
      recommendation = `Minor protein shortfall of ${proteinShortfall}g. Consider adding a quick protein option.`;
    } else {
      recommendation = `You have enough protein for the next ${daysToplan} days. Focus on variety and vegetables.`;
    }

    return {
      missing_items: missingItems,
      protein_status: {
        needed: totalProteinNeeded,
        available: proteinInInventory,
        shortfall: proteinShortfall,
      },
      recommendation,
    };
  }

  private estimateProteinInInventory(items: InventoryItem[]): number {
    // Rough protein estimates per serving
    const proteinPerServing: Record<string, number> = {
      chicken: 30,
      beef: 25,
      fish: 25,
      salmon: 25,
      eggs: 6,
      milk: 8,
      yogurt: 15,
      cheese: 7,
      tofu: 10,
      beans: 8,
      turkey: 28,
      pork: 22,
    };

    let totalProtein = 0;

    for (const item of items) {
      const name = item.name.toLowerCase();
      for (const [protein, amount] of Object.entries(proteinPerServing)) {
        if (name.includes(protein)) {
          totalProtein += amount * (item.estimated_servings || 1);
          break;
        }
      }
    }

    return totalProtein;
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
