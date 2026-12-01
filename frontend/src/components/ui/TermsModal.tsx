"use client";

import { useState, type UIEvent } from "react";
import { ScrollText, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface TermsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAccept: () => void;
}

export function TermsModal({ isOpen, onClose, onAccept }: TermsModalProps) {
    const [canAccept, setCanAccept] = useState(false);

    if (!isOpen) return null;

    const handleScroll = (e: UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop <= clientHeight + 20) {
            setCanAccept(true);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm">
            <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-2xl max-h-[92vh]">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4 bg-[var(--color-muted)] shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
                            <ScrollText className="h-5 w-5 text-[var(--color-primary)]" />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-[var(--color-foreground)] leading-tight">
                                Terms & Conditions
                            </h3>
                            <p className="text-xs text-[var(--color-muted-foreground)]">
                                BOCTOC Manager · NSG Softwares
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-full p-2 text-[var(--color-muted-foreground)] hover:bg-[var(--color-card)] hover:text-[var(--color-foreground)] transition-colors"
                        type="button"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Content */}
                <div
                    className="flex-1 overflow-y-auto px-5 py-5 text-sm text-[var(--color-muted-foreground)] leading-relaxed"
                    onScroll={handleScroll}
                >
                    <div className="space-y-6">
                        <p className="text-[var(--color-foreground)]">
                            By subscribing to cloud services provided by{" "}
                            <strong>NSG Softwares</strong>, you acknowledge and agree to abide
                            by the terms and conditions outlined below. These terms govern
                            your use, access, and responsibilities regarding NSG Softwares’
                            cloud infrastructure and are binding upon all users and clients.
                        </p>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                1. Service Commitment
                            </h4>
                            <p>
                                NSG Softwares is committed to providing reliable and
                                professional-grade cloud services, including secure data
                                storage, remote access environments, managed virtual servers,
                                and technical support. Services are strictly intended for
                                business, organizational, or professional use. Personal or
                                non-commercial usage is not supported. NSG Softwares maintains
                                infrastructure and technical protocols in accordance with modern
                                industry standards and aims to deliver high uptime and data
                                integrity.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                2. Access & Usage Policy
                            </h4>
                            <p>
                                Clients are granted secure, authenticated access to cloud
                                resources via remote access protocols and dashboards. FTP access
                                is enabled for a period of 11 months during the active service
                                cycle. In the 12th month, FTP access is suspended unless the
                                account is renewed. After service termination, data retrieval
                                may be requested within a limited window, subject to a{" "}
                                <strong>₹1000/day</strong> data access fee.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                3. Payment & Renewal Terms
                            </h4>
                            <p>
                                Clients must adhere to their billing cycle and make payments in
                                a timely manner. Renewals must be completed within the 11th
                                month to avoid service disruption. The 12th month will be
                                considered a grace period with suspended access. Services may be
                                suspended or terminated in the event of non-payment, especially
                                after three official reminders.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                4. Data Security & Backup
                            </h4>
                            <p className="mb-2">
                                Clients retain full ownership of all data hosted on NSG
                                Softwares’ infrastructure. NSG Softwares will not access, view,
                                or share client data without explicit written permission. A
                                three-layer backup mechanism is in place:
                            </p>
                            <ul className="list-disc pl-5 space-y-1">
                                <li>Two automated, periodic backups.</li>
                                <li>One manually executed backup script.</li>
                                <li>
                                    Only the most recent daily backup is made available upon
                                    authorized request.
                                </li>
                            </ul>
                            <p className="mt-2">
                                Backup retrievals must be requested by verified representatives
                                of the client.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                5. Compliance & Legal Obligations
                            </h4>
                            <p>
                                Clients must not store or transmit unlawful, prohibited, or
                                anti-national content using NSG Softwares’ services. NSG
                                Softwares complies with applicable laws, including the
                                Information Technology Act, 2000, and will provide data only
                                when legally obligated.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                6. Service Limitations & Enforcement
                            </h4>
                            <p>
                                NSG Softwares reserves the right to suspend or terminate
                                services due to misuse of service, breach of policies, failure
                                to comply with terms, or non-payment. In case of contract
                                expiration, NSG Softwares reserves the right to communicate
                                directly with the end users hosted under the reseller’s or
                                partner’s infrastructure.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                7. Client Responsibilities
                            </h4>
                            <p>
                                Clients are responsible for safeguarding their credentials and
                                administrative accounts. NSG Softwares is not liable for
                                unauthorized access due to credential misuse. Enterprise clients
                                must maintain a minimum monthly cloud business of{" "}
                                <strong>₹3,00,000</strong>. All technical issues should be
                                reported within 24–48 working hours for resolution. NSG
                                Softwares is not responsible for failures caused by third-party
                                tools or software used by the client.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                8. Availability and Maintenance
                            </h4>
                            <p>
                                NSG Softwares strives for 24/7 service availability with minimal
                                downtime. Planned maintenance windows will be announced in
                                advance. Clients own all intellectual rights to their stored
                                content and hosted assets.
                            </p>
                        </section>

                        <section>
                            <h4 className="font-semibold text-[var(--color-foreground)] mb-1.5">
                                9. Acceptance
                            </h4>
                            <p>
                                By subscribing to NSG Softwares’ services or submitting a
                                service agreement, you confirm that you have read, understood,
                                and agreed to all the terms and conditions outlined above.
                            </p>
                        </section>

                        <div className="pt-6 mt-4 border-t border-dashed border-[var(--color-border)] text-center">
                            <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                                — End of Terms & Conditions —
                            </p>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 border-t border-[var(--color-border)] px-5 py-4 bg-[var(--color-muted)] shrink-0">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        className="w-full sm:w-auto"
                    >
                        Decline & Close
                    </Button>
                    <Button
                        disabled={!canAccept}
                        onClick={() => {
                            onAccept();
                            onClose();
                        }}
                        className="w-full sm:w-auto min-w-[180px]"
                    >
                        {canAccept ? "I Accept the Terms" : "Scroll to bottom to accept"}
                    </Button>
                </div>
            </div>
        </div>
    );
}