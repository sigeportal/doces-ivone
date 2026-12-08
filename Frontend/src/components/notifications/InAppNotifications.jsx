import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Package } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function InAppNotifications({ notifications, onDismiss }) {
  return (
    <div className="fixed top-24 right-4 z-50 space-y-3 max-w-sm">
      <AnimatePresence>
        {notifications.map((notification) => (
          <motion.div
            key={notification.id}
            initial={{ opacity: 0, x: 100, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 100, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="bg-card text-foreground rounded-2xl shadow-2xl border border-border overflow-hidden"
          >
            <div className="p-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-primary text-primary-foreground rounded-xl flex items-center justify-center flex-shrink-0">
                  <Package className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-foreground text-sm mb-0.5">
                    {notification.message}
                  </h4>
                  <p className="text-xs text-muted-foreground">{notification.status}</p>
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 flex-shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={() => onDismiss(notification.id)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <motion.div
              className="h-1 bg-primary"
              initial={{ width: "100%" }}
              animate={{ width: "0%" }}
              transition={{ duration: 8, ease: "linear" }}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
