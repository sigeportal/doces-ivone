import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, Gift } from "lucide-react";

export default function OrderSuccessModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 30 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 30 }}
            transition={{ type: "spring", stiffness: 300, damping: 30, duration: 0.4 }}
            className="relative z-10 w-full max-w-md"
          >
            <Card className="overflow-hidden border border-border bg-card text-foreground shadow-2xl rounded-3xl">
              <CardContent className="p-6 sm:p-8">
                {/* Animação Caixa de Confeitaria */}
                <div
                  className="relative h-48 sm:h-52 mb-6 flex items-center justify-center"
                  style={{ perspective: "1000px" }}
                >
                  <div className="relative w-32 h-32 sm:w-36 sm:h-36">
                    {/* Tampa da caixa de doces */}
                    <motion.div
                      initial={{ rotateX: 0, originY: 1 }}
                      animate={{ rotateX: -110 }}
                      transition={{
                        duration: 0.5,
                        ease: "circOut",
                        delay: 1.0,
                      }}
                      className="absolute top-0 left-0 w-full h-9 bg-primary rounded-t-xl border-2 border-border shadow-md"
                      style={{ transformStyle: "preserve-3d", zIndex: 10 }}
                    >
                      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                        <Gift className="w-4 h-4 text-primary-foreground" />
                      </div>
                    </motion.div>

                    {/* Corpo da caixa de confeitaria */}
                    <div className="absolute top-9 left-0 w-full h-24 sm:h-28 bg-secondary rounded-b-xl border-2 border-t-0 border-border shadow-xl flex items-center justify-center">
                      <div className="w-3 h-full bg-primary/25" />
                    </div>

                    {/* Bolo entrando na caixa */}
                    <motion.div
                      initial={{ y: -120, opacity: 0, scale: 0.5 }}
                      animate={{ y: 52, opacity: 1, scale: 1 }}
                      transition={{
                        type: "spring",
                        stiffness: 150,
                        damping: 15,
                        delay: 0.3,
                      }}
                      exit={{ opacity: 0 }}
                      className="absolute left-1/2 transform -translate-x-1/2 text-5xl"
                      style={{ zIndex: 8, top: 0 }}
                    >
                      <motion.span
                        initial={{ opacity: 1 }}
                        animate={{ opacity: [1, 1, 0] }}
                        transition={{
                          duration: 0.5,
                          delay: 1.0,
                        }}
                        style={{ display: "inline-block" }}
                      >
                        🎂
                      </motion.span>
                    </motion.div>

                    {/* Partículas de celebração */}
                    {[...Array(10)].map((_, i) => (
                      <motion.div
                        key={i}
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{
                          scale: [0, 1.2, 0],
                          opacity: [0, 1, 0],
                          x: `calc(-50% + ${Math.cos((i * 36 * Math.PI) / 180) * 80}px)`,
                          y: `calc(-50% + ${Math.sin((i * 36 * Math.PI) / 180) * 80}px)`,
                        }}
                        transition={{
                          duration: 0.8,
                          ease: "easeOut",
                          delay: 1.5 + i * 0.03,
                        }}
                        className="absolute top-1/2 left-1/2 w-3 h-3 bg-primary rounded-full"
                      />
                    ))}
                  </div>
                </div>

                {/* Mensagem de sucesso */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: "easeOut", delay: 1.7 }}
                  className="text-center space-y-4"
                >
                  <div className="flex justify-center">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 250, damping: 12, delay: 1.6 }}
                      className="w-14 h-14 bg-secondary border border-border rounded-full flex items-center justify-center"
                    >
                      <CheckCircle className="w-8 h-8 text-primary" />
                    </motion.div>
                  </div>
                  <div>
                    <h3 className="font-serif-title text-2xl font-bold text-foreground mb-2">
                      Pedido Recebido com Carinho!
                    </h3>
                    <p className="text-sm text-muted-foreground px-2 leading-relaxed">
                      Sua encomenda já chegou à confeitaria Doces Ivone. Acompanhe o preparo em tempo real na aba Meus Pedidos!
                    </p>
                  </div>
                  <div className="pt-2">
                    <Button
                      onClick={onClose}
                      className="w-full bg-primary hover:bg-primary/90 text-primary-foreground py-6 text-base font-bold rounded-full shadow-lg shadow-primary/25 transition-all"
                    >
                      Acompanhar Meu Pedido
                    </Button>
                  </div>
                </motion.div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
