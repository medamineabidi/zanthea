import { useState, useRef } from "react";
import Scroll from "@/components/Scroll";
import { X, ChevronRight, ChevronDown } from "lucide-react";
import { ZantheaModal, type ZantheaModalRef } from "./ZantheaModal";
import { ZantheaTooltip } from "./shared/ZantheaTooltip";

interface InfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const faqs = [
  {
    question: "What is Zanthea?",
    answer: "Zanthea is a private financial workstation for tracking, analyzing, and understanding your investments. It is a personal tool for your own portfolio, not a trading platform."
  },
  {
    question: "Where is my data stored?",
    answer: "Your portfolio data lives on this device. Zanthea stores your transactions and positions locally and fetches market prices from external data providers as needed. No portfolio data is uploaded to external servers."
  },
  {
    question: "Does Zanthea have access to my investments?",
    answer: "No. Zanthea does not connect to your brokerage accounts. It holds no credentials to your investments. The market data it shows is fetched through third-party providers over public APIs. Your portfolio entries are yours alone."
  },
  {
    question: "Is Zanthea a trading app?",
    answer: "Not today. Zanthea is for tracking and analysis. There is no order routing, no brokerage integration, and no ability to buy or sell assets through the app."
  },
  {
    question: "What happens when I lock the app?",
    answer: "Locking sends you to the unlock screen. You return by entering your password, the same one you used to set up Zanthea. There is no automatic locking; you lock manually when you are done."
  }
];

export function InfoModal({ isOpen, onClose }: InfoModalProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(-1);
  const modalRef = useRef<ZantheaModalRef>(null);

  return (
    <ZantheaModal ref={modalRef} isOpen={isOpen} onClose={onClose} className="w-full max-w-3xl max-h-[85vh]">
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-6 py-4 shrink-0">
        <div>
            <h2 className="font-ui text-lg font-semibold text-zinc-100">FAQ</h2>
        </div>
        <ZantheaTooltip content="Close">
          <button
            onClick={() => modalRef.current?.close()}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 transition-colors hover:text-zinc-300 hover:border-zinc-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </ZantheaTooltip>
      </div>

      <Scroll className="p-6 max-h-[calc(85vh-72px)]">
        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          Select a question below to learn more about how Zanthea works.<br />
          For further inquiries, don't hesitate to shoot us an email at zanthea.support@gmail.com.
        </p>

        <div className="space-y-2">
          {faqs.map((faq, index) => {
            const isOpen = openFaqIndex === index;

            return (
              <div
                key={index}
                className="rounded-xl bg-[#1A1A1D] border border-zinc-800/50 overflow-hidden transition-colors duration-200"
              >
                <button
                  onClick={() => setOpenFaqIndex(openFaqIndex === index ? null : index)}
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-zinc-800/40 transition-colors focus:outline-none"
                >
                  <span className="font-medium text-zinc-200 text-sm pr-8">
                    {faq.question}
                  </span>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-zinc-400 shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-zinc-400 shrink-0" />
                  )}
                </button>

                <div
                  className={`grid transition-all duration-200 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                >
                  <div className="overflow-hidden">
                    <div className="p-4 pt-0 text-sm text-zinc-400 leading-relaxed">
                      {faq.answer}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Scroll>
    </ZantheaModal>
  );
}
