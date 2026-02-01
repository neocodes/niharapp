import { useEffect, useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Refrigerator,
  ShoppingCart,
  Camera,
  Plus,
  X,
  Check,
  ExternalLink,
  Package,
  AlertTriangle,
} from 'lucide-react';
import { inventory } from '../lib/api';
import { cn, formatDate } from '../lib/utils';

interface InventoryData {
  id: string;
  scan_datetime: string;
  items: Array<{
    name: string;
    quantity: number;
    unit: string;
    category: string;
    estimated_servings?: number;
  }>;
  confidence?: number;
}

interface ShoppingList {
  id: string;
  created_at: string;
  items: Array<{
    name: string;
    quantity: number;
    unit: string;
    category: string;
    priority: string;
    estimated_price?: number;
  }>;
  status: string;
  estimated_total?: number;
  order_url?: string;
}

interface MissingItems {
  missing_items: Array<{
    name: string;
    quantity: number;
    unit: string;
    category: string;
    priority: string;
    estimated_price?: number;
  }>;
  protein_status: {
    needed: number;
    available: number;
    shortfall: number;
  };
  recommendation: string;
}

export default function Inventory() {
  const [currentInventory, setCurrentInventory] = useState<InventoryData | null>(null);
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([]);
  const [missingItems, setMissingItems] = useState<MissingItems | null>(null);
  const [loading, setLoading] = useState(true);
  const [showScanModal, setShowScanModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [invRes, listsRes, missingRes] = await Promise.all([
        inventory.getCurrent(),
        inventory.getShoppingLists(5),
        inventory.getMissing(3),
      ]);
      setCurrentInventory(invRes.data.data);
      setShoppingLists(listsRes.data.data);
      setMissingItems(missingRes.data.data);
    } catch (error) {
      console.error('Failed to fetch inventory:', error);
    } finally {
      setLoading(false);
    }
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;

    setUploading(true);
    try {
      await inventory.scan(acceptedFiles[0]);
      setShowScanModal(false);
      fetchData();
    } catch (error) {
      console.error('Failed to scan fridge:', error);
    } finally {
      setUploading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpeg', '.jpg', '.png', '.webp'],
    },
    maxFiles: 1,
    disabled: uploading,
  });

  const generateShoppingList = async () => {
    setGenerating(true);
    try {
      await inventory.generateShoppingList(3);
      fetchData();
    } catch (error) {
      console.error('Failed to generate shopping list:', error);
    } finally {
      setGenerating(false);
    }
  };

  const approveList = async (id: string) => {
    try {
      const response = await inventory.approveShoppingList(id);
      // Open order URL if provided
      if (response.data.data.order_url) {
        window.open(response.data.data.order_url, '_blank');
      }
      fetchData();
    } catch (error) {
      console.error('Failed to approve list:', error);
    }
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      protein: 'bg-blue-100 text-blue-700',
      carbs: 'bg-yellow-100 text-yellow-700',
      vegetables: 'bg-green-100 text-green-700',
      fruits: 'bg-orange-100 text-orange-700',
      dairy: 'bg-purple-100 text-purple-700',
      condiments: 'bg-gray-100 text-gray-700',
      other: 'bg-gray-100 text-gray-700',
    };
    return colors[category] || colors.other;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory & Shopping</h1>
          <p className="text-gray-500">Track your fridge and generate shopping lists</p>
        </div>
        <button
          onClick={() => setShowScanModal(true)}
          className="btn btn-primary flex items-center gap-2"
        >
          <Camera className="w-4 h-4" />
          Scan Fridge
        </button>
      </div>

      {/* Protein Status Alert */}
      {missingItems && missingItems.protein_status.shortfall > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium text-yellow-800">Protein Shortfall</h4>
            <p className="text-sm text-yellow-700 mt-1">
              {missingItems.recommendation}
            </p>
            <div className="mt-2 text-sm">
              <span className="text-yellow-800">
                Needed: {missingItems.protein_status.needed}g |{' '}
                Available: {missingItems.protein_status.available}g |{' '}
                <span className="font-medium">
                  Shortfall: {missingItems.protein_status.shortfall}g
                </span>
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Current Inventory */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Current Inventory</h3>
            {currentInventory && (
              <span className="text-sm text-gray-500">
                Scanned {formatDate(currentInventory.scan_datetime)}
              </span>
            )}
          </div>

          {!currentInventory ? (
            <div className="text-center py-8">
              <Refrigerator className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No inventory scan yet</p>
              <button
                onClick={() => setShowScanModal(true)}
                className="btn btn-primary mt-4"
              >
                Scan Your Fridge
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {currentInventory.items.map((item, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'px-2 py-1 rounded text-xs font-medium',
                        getCategoryColor(item.category)
                      )}
                    >
                      {item.category}
                    </span>
                    <span className="font-medium text-gray-900">{item.name}</span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {item.quantity} {item.unit}
                    {item.estimated_servings && (
                      <span className="ml-2 text-gray-400">
                        (~{item.estimated_servings} servings)
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Shopping Lists */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Shopping Lists</h3>
            <button
              onClick={generateShoppingList}
              disabled={generating}
              className="btn btn-secondary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {generating ? 'Generating...' : 'Generate List'}
            </button>
          </div>

          {shoppingLists.length === 0 ? (
            <div className="text-center py-8">
              <ShoppingCart className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No shopping lists yet</p>
              <button
                onClick={generateShoppingList}
                disabled={generating}
                className="btn btn-primary mt-4"
              >
                Generate Shopping List
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {shoppingLists.map((list) => (
                <div key={list.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'px-2 py-1 rounded text-xs font-medium',
                          list.status === 'pending'
                            ? 'bg-yellow-100 text-yellow-700'
                            : list.status === 'approved'
                            ? 'bg-blue-100 text-blue-700'
                            : list.status === 'ordered'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-green-100 text-green-700'
                        )}
                      >
                        {list.status}
                      </span>
                      <span className="text-sm text-gray-500">
                        {formatDate(list.created_at)}
                      </span>
                    </div>
                    {list.estimated_total && (
                      <span className="font-medium text-gray-900">
                        ~${list.estimated_total.toFixed(2)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 mb-3">
                    {list.items.slice(0, 5).map((item, i) => (
                      <span
                        key={i}
                        className="px-2 py-1 bg-gray-100 rounded text-sm text-gray-600"
                      >
                        {item.quantity} {item.unit} {item.name}
                      </span>
                    ))}
                    {list.items.length > 5 && (
                      <span className="px-2 py-1 text-sm text-gray-500">
                        +{list.items.length - 5} more
                      </span>
                    )}
                  </div>

                  {list.status === 'pending' && (
                    <button
                      onClick={() => approveList(list.id)}
                      className="btn btn-success flex items-center gap-2"
                    >
                      <Check className="w-4 h-4" />
                      Approve & Order
                    </button>
                  )}

                  {list.order_url && (
                    <a
                      href={list.order_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary flex items-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open in Store
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Scan Fridge Modal */}
      {showScanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-gray-900/50"
            onClick={() => setShowScanModal(false)}
          />
          <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg">
            <div className="border-b border-gray-200 p-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Scan Your Fridge</h3>
              <button
                onClick={() => setShowScanModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4">
              <div
                {...getRootProps()}
                className={cn(
                  'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
                  isDragActive
                    ? 'border-primary-500 bg-primary-50'
                    : 'border-gray-300 hover:border-gray-400',
                  uploading && 'opacity-50 cursor-not-allowed'
                )}
              >
                <input {...getInputProps()} />
                {uploading ? (
                  <div className="flex flex-col items-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mb-2" />
                    <p className="text-gray-600">Analyzing fridge contents...</p>
                  </div>
                ) : (
                  <>
                    <Refrigerator className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-600">
                      Take a photo of your open fridge
                    </p>
                    <p className="text-sm text-gray-400 mt-1">
                      AI will identify the items and estimate quantities
                    </p>
                  </>
                )}
              </div>

              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <h4 className="font-medium text-gray-900 mb-2">Tips for better results:</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>* Open your fridge fully and use good lighting</li>
                  <li>* Make sure items are visible and not overlapping</li>
                  <li>* Include multiple shelves if possible</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
