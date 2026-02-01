import { Router, Request, Response } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { InventoryModel, ShoppingListModel } from '../models/InventoryModel.js';
import { PantryAgent } from '../agents/PantryAgent.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Configure multer for file uploads
const uploadDir = path.join(process.cwd(), 'uploads', 'fridge');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
    }
  },
});

// Upload fridge photo and analyze
router.post('/scan', authMiddleware, upload.single('photo'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No photo uploaded' });
      return;
    }

    const pantryAgent = new PantryAgent();
    const inventory = await pantryAgent.analyzeFridgePhoto(
      req.user!.userId,
      req.file.path
    );

    if (!inventory) {
      res.status(500).json({ success: false, error: 'Failed to analyze fridge photo' });
      return;
    }

    res.status(201).json({ success: true, data: inventory });
  } catch (error) {
    console.error('Fridge scan error:', error);
    res.status(500).json({ success: false, error: 'Failed to scan fridge' });
  }
});

// Get current inventory
router.get('/current', authMiddleware, async (req: Request, res: Response) => {
  try {
    const inventory = await InventoryModel.getLatest(req.user!.userId);
    res.json({ success: true, data: inventory });
  } catch (error) {
    console.error('Get inventory error:', error);
    res.status(500).json({ success: false, error: 'Failed to get inventory' });
  }
});

// Get inventory history
router.get('/history', authMiddleware, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const history = await InventoryModel.getHistory(req.user!.userId, limit);

    res.json({ success: true, data: history });
  } catch (error) {
    console.error('Get inventory history error:', error);
    res.status(500).json({ success: false, error: 'Failed to get inventory history' });
  }
});

// Update inventory items manually
router.put('/:id/items', authMiddleware, async (req: Request, res: Response) => {
  try {
    const inventory = await InventoryModel.updateItems(req.params.id, req.body.items);
    res.json({ success: true, data: inventory });
  } catch (error) {
    console.error('Update inventory error:', error);
    res.status(500).json({ success: false, error: 'Failed to update inventory' });
  }
});

// Get missing items analysis
router.get('/missing', authMiddleware, async (req: Request, res: Response) => {
  try {
    const days = parseInt(req.query.days as string) || 3;
    const pantryAgent = new PantryAgent();
    const analysis = await pantryAgent.getMissingItems(req.user!.userId, days);

    res.json({ success: true, data: analysis });
  } catch (error) {
    console.error('Get missing items error:', error);
    res.status(500).json({ success: false, error: 'Failed to analyze missing items' });
  }
});

// Generate shopping list
router.post('/shopping-list/generate', authMiddleware, async (req: Request, res: Response) => {
  try {
    const days = parseInt(req.body.days as string) || 3;
    const pantryAgent = new PantryAgent();
    const shoppingList = await pantryAgent.generateShoppingList(req.user!.userId, days);

    if (!shoppingList) {
      res.status(500).json({ success: false, error: 'Failed to generate shopping list' });
      return;
    }

    res.status(201).json({ success: true, data: shoppingList });
  } catch (error) {
    console.error('Generate shopping list error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate shopping list' });
  }
});

// Get shopping lists
router.get('/shopping-list', authMiddleware, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const lists = await ShoppingListModel.getByUser(req.user!.userId, limit);

    res.json({ success: true, data: lists });
  } catch (error) {
    console.error('Get shopping lists error:', error);
    res.status(500).json({ success: false, error: 'Failed to get shopping lists' });
  }
});

// Get pending shopping lists
router.get('/shopping-list/pending', authMiddleware, async (req: Request, res: Response) => {
  try {
    const lists = await ShoppingListModel.getPending(req.user!.userId);
    res.json({ success: true, data: lists });
  } catch (error) {
    console.error('Get pending shopping lists error:', error);
    res.status(500).json({ success: false, error: 'Failed to get pending lists' });
  }
});

// Get single shopping list
router.get('/shopping-list/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const list = await ShoppingListModel.findById(req.params.id);

    if (!list) {
      res.status(404).json({ success: false, error: 'Shopping list not found' });
      return;
    }

    res.json({ success: true, data: list });
  } catch (error) {
    console.error('Get shopping list error:', error);
    res.status(500).json({ success: false, error: 'Failed to get shopping list' });
  }
});

// Update shopping list items
router.put('/shopping-list/:id/items', authMiddleware, async (req: Request, res: Response) => {
  try {
    const list = await ShoppingListModel.updateItems(req.params.id, req.body.items);
    res.json({ success: true, data: list });
  } catch (error) {
    console.error('Update shopping list error:', error);
    res.status(500).json({ success: false, error: 'Failed to update shopping list' });
  }
});

// Approve shopping list
router.post('/shopping-list/:id/approve', authMiddleware, async (req: Request, res: Response) => {
  try {
    const list = await ShoppingListModel.approve(req.params.id);

    // Generate order URL for handoff
    // In production, this would integrate with DoorDash/Uber Eats APIs
    const orderUrl = generateOrderHandoffUrl(list);

    res.json({
      success: true,
      data: {
        ...list,
        order_url: orderUrl,
      },
      message: 'Shopping list approved. Click the order URL to complete your order.',
    });
  } catch (error) {
    console.error('Approve shopping list error:', error);
    res.status(500).json({ success: false, error: 'Failed to approve shopping list' });
  }
});

// Mark as ordered
router.post('/shopping-list/:id/ordered', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { order_url, delivery_id } = req.body;
    const list = await ShoppingListModel.markOrdered(req.params.id, order_url, delivery_id);

    res.json({ success: true, data: list });
  } catch (error) {
    console.error('Mark ordered error:', error);
    res.status(500).json({ success: false, error: 'Failed to mark as ordered' });
  }
});

// Mark as delivered
router.post('/shopping-list/:id/delivered', authMiddleware, async (req: Request, res: Response) => {
  try {
    const list = await ShoppingListModel.markDelivered(req.params.id);
    res.json({ success: true, data: list });
  } catch (error) {
    console.error('Mark delivered error:', error);
    res.status(500).json({ success: false, error: 'Failed to mark as delivered' });
  }
});

// Helper function to generate order handoff URL
function generateOrderHandoffUrl(list: any): string {
  // In production, this would create a deep link to DoorDash/Instacart/etc.
  // For MVP, we create a formatted shopping list that can be shared

  const items = list.items
    .map((item: any) => `${item.quantity} ${item.unit} ${item.name}`)
    .join(', ');

  const storeQuery = list.store_preference || 'grocery store';

  // Example: Create a Google search link for nearby stores
  const searchQuery = encodeURIComponent(`${storeQuery} near me`);

  return `https://www.google.com/maps/search/${searchQuery}`;
}

export default router;
